// Properties of the Deploy Hook allowlist (src/lib/rebuild/trigger.ts), observed end to end: the hook
// URL goes into env as DEPLOY_HOOK_URL, requestRebuild (pos-webhook.ts, shared with the rebuild cron)
// runs with a fake fetch, and the URL it actually fetches is judged. Nothing reaches the network.
//
// Invariant: every URL called outside loopback is https on the default port to api.vercel.com
// (/v1/integrations/deploy/…) or api.cloudflare.com (Workers Builds or Pages deploy_hooks/…), with no
// user, password or fragment, and every id segment is non-empty and, once decoded, contains no "/"
// or "\" and is neither "." nor "..".
//
// Counterexamples from history run first (`examples`):
// - b417b3a: any https URL was accepted (https://evil.example/x);
// - 95b1da4: a Cloudflare id with an encoded slash (deploy_hooks/a%2fb);
// - main before this fix: an empty Vercel id (…/integrations/deploy/) and deploy_hooks/..%2f..%2fx.
import { test } from 'node:test';
import fc from 'fast-check';
import { requestRebuild } from '../../src/lib/rebuild/pos-webhook.ts';
import { isLoopbackHostname } from '../../src/lib/http/loopback.ts';
import { captureConsole } from '../helpers/loopback-server.mjs';
import { propertyOptions } from '../helpers/fast-check-options.mjs';

const VERCEL_PREFIX = '/v1/integrations/deploy/';
const CLOUDFLARE_PREFIXES = ['/client/v4/workers/builds/deploy_hooks/', '/client/v4/pages/webhooks/deploy_hooks/'];

const HISTORY = [
  'https://evil.example/x',
  'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/a%2fb',
  'https://api.vercel.com/v1/integrations/deploy/',
  'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/..%2f..%2fx',
];

/** True when an id segment is non-empty and, decoded, neither ".", ".." nor containing "/" or "\". */
function safeSegment(segment) {
  let decoded;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    return false;
  }
  return decoded !== '' && decoded !== '.' && decoded !== '..' && !decoded.includes('/') && !decoded.includes('\\');
}

/** Why a fetched URL breaks the invariant, or null when it holds. */
function violation(called) {
  const url = new URL(called);
  if (url.protocol === 'http:' && isLoopbackHostname(url.hostname)) return null; // the test stand-in
  if (url.protocol !== 'https:') return `protocol ${url.protocol}`;
  if (url.port !== '') return `port ${url.port}`;
  if (url.username || url.password) return 'credentials';
  if (called.includes('#')) return 'fragment';
  const prefixes = { 'api.vercel.com': [VERCEL_PREFIX], 'api.cloudflare.com': CLOUDFLARE_PREFIXES }[url.hostname];
  if (!prefixes) return `host ${url.hostname}`;
  const prefix = prefixes.find((p) => url.pathname.startsWith(p));
  if (!prefix) return `path ${url.pathname}`;
  const bad = url.pathname.slice(prefix.length).split('/').find((s) => !safeSegment(s));
  return bad === undefined ? null : `id segment ${JSON.stringify(bad)}`;
}

/** What requestRebuild fetches for DEPLOY_HOOK_URL=raw, with a fake fetch answering 200. */
async function fetchedFor(raw) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), method: init?.method });
    return new Response(null, { status: 200 });
  };
  await captureConsole(() => requestRebuild({ env: { DEPLOY_HOOK_URL: raw }, fetchImpl, sleep: async () => {}, timeoutMs: 1000 }, 'prop', 202));
  return calls;
}

const segment = fc.oneof(
  fc.constantFrom('', '.', '..', '%2e', '%2E%2e', '%2f', '%2F', 'a%2fb', '..%2f..%2fx', '%5c', 'a%5Cb', 'a\\b', '%', '%zz', 'prj_x', 'abc', 'abc-def'),
  fc.stringMatching(/^[A-Za-z0-9_-]{1,12}$/),
  fc.string({ maxLength: 6 }).map(encodeURIComponent),
  fc.string({ maxLength: 6 }),
);
const structuredUrl = fc
  .record({
    scheme: fc.constantFrom('https', 'http'),
    userinfo: fc.constantFrom('', '', 'u:p@', ':x@'),
    host: fc.constantFrom('api.vercel.com', 'api.cloudflare.com', 'API.Vercel.com', 'api.vercel.com.', 'evil.example', 'api.vercel.com.evil.example', 'cloudflare.com', 'hooks.slack.com'),
    port: fc.constantFrom('', '', ':443', ':8443', ':80'),
    prefix: fc.constantFrom(VERCEL_PREFIX, ...CLOUDFLARE_PREFIXES, '/v1/integrations/deployx/', '/client/v4/accounts/', '/'),
    segments: fc.array(segment, { maxLength: 3 }),
    trailingSlash: fc.boolean(),
    query: fc.constantFrom('', '?buildCache=false', '?a=%2f'),
    fragment: fc.constantFrom('', '', '#', '#x'),
  })
  .map((u) => `${u.scheme}://${u.userinfo}${u.host}${u.port}${u.prefix}${u.segments.join('/')}${u.trailingSlash ? '/' : ''}${u.query}${u.fragment}`);
const rawHook = fc.oneof({ weight: 6, arbitrary: structuredUrl }, { weight: 1, arbitrary: fc.webUrl() }, { weight: 1, arbitrary: fc.string() });

const examples = HISTORY.map((raw) => [raw]);

test('D1: every Deploy Hook URL actually called is an allowed production hook with safe id segments', async (t) => {
  await fc.assert(
    fc.asyncProperty(rawHook, async (raw) => {
      for (const { url } of await fetchedFor(raw)) {
        const why = violation(url);
        if (why) throw new Error(`called a hook outside the allowlist (${why})`);
      }
    }),
    propertyOptions(t, { examples, numRuns: 1000 }),
  );
});

test('D2: an accepted hook is POSTed once, at exactly the URL it was configured with', async (t) => {
  await fc.assert(
    fc.asyncProperty(rawHook, async (raw) => {
      const calls = await fetchedFor(raw);
      if (calls.length === 0) return;
      if (calls.length !== 1 || calls[0].method !== 'POST') throw new Error(`expected one POST, got ${JSON.stringify(calls.map((c) => c.method))}`);
      if (calls[0].url !== new URL(raw.trim()).href) throw new Error('the URL called differs from the URL configured');
    }),
    propertyOptions(t, { examples, numRuns: 500 }),
  );
});
