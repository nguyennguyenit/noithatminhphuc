// Security headers the Worker adds to on-demand responses (src/lib/http/security-headers.ts):
// exactly what public/_headers attaches to those paths (Cloudflare applies that file to static
// assets only), never overriding a route's own value. public/_redirects has no rule for those
// paths: the middleware's only redirect is the trailing slash (tests/trailing-slash-redirect.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SECURITY_HEADERS, withSecurityHeaders } from '../src/lib/http/security-headers.ts';
import { headersFor, redirectFor } from './helpers/cloudflare-rules.mjs';

// Routes rendered by the Worker, written by hand because `pnpm test` runs without a build; the same
// check over the built manifest's routes (onDemandRoutes) is in tests/dist/dist-rebuild.test.mjs.
const ON_DEMAND = ['/lien-he', '/api/pos-webhook', '/api/rebuild-cron', '/api/freshness-cron'];

test('the constants equal what public/_headers attaches to every on-demand path', () => {
  const expected = Object.fromEntries(SECURITY_HEADERS.map(([k, v]) => [k.toLowerCase(), v]));
  for (const p of ON_DEMAND) {
    assert.deepEqual(headersFor(p), expected, p);
    assert.deepEqual(headersFor(`${p}/`), expected, `${p}/`);
  }
  // Positive control: a narrower rule is seen, so the equality above is not vacuous.
  assert.ok('cache-control' in headersFor('/images/x.jpg'));
});

test('the set itself: Referrer-Policy and Permissions-Policy, no obsolete X-XSS-Protection', () => {
  const names = SECURITY_HEADERS.map(([k]) => k.toLowerCase());
  for (const name of ['x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy', 'content-security-policy']) {
    assert.ok(names.includes(name), name);
  }
  assert.ok(!names.includes('x-xss-protection'));
  assert.equal(new Set(names).size, names.length, 'each header once');
});

test('vercel.json (the rollback host) sets the same security headers site-wide', () => {
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const siteWide = vercel.headers.find((rule) => rule.source === '/(.*)');
  assert.ok(siteWide, 'the site-wide rule exists');
  assert.deepEqual(
    siteWide.headers.map(({ key, value }) => [key, value]).sort(),
    SECURITY_HEADERS.map(([k, v]) => [k, v]).sort(),
  );
});

test('no rule of public/_redirects matches an on-demand path', () => {
  for (const p of ON_DEMAND) {
    assert.equal(redirectFor(p), null, p);
    assert.equal(redirectFor(`${p}/`), null, `${p}/`);
  }
  assert.ok(redirectFor('/studio/x'), 'positive control: a splat rule matches');
});

test('adds every header to a response that has none', () => {
  const res = withSecurityHeaders(new Response('ok', { headers: { 'content-type': 'text/plain' } }));
  for (const [k, v] of SECURITY_HEADERS) assert.equal(res.headers.get(k), v, k);
  assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(res.headers.get('x-xss-protection'), null);
  assert.equal(res.headers.get('content-type'), 'text/plain');
});

test("keeps a route's own value", () => {
  const res = withSecurityHeaders(new Response('ok', { headers: { 'X-Frame-Options': 'SAMEORIGIN' } }));
  assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('immutable headers (Response.redirect): copied, status and Location kept', () => {
  const original = Response.redirect('https://www.noithatminhphuc.com/', 301);
  assert.throws(() => original.headers.set('x-test', '1'), 'positive control: headers are immutable');
  const res = withSecurityHeaders(original);
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://www.noithatminhphuc.com/');
  for (const [k, v] of SECURITY_HEADERS) assert.equal(res.headers.get(k), v, k);
});
