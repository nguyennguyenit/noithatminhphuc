// Source-only checks of the rebuild batch: the cache rules public/_headers and vercel.json give
// the two JSON files the build writes, and the crons (wrangler.jsonc, none in vercel.json). They read
// no build output, so they live here and not in tests/dist (scripts/test-nonempty.mjs --empty-build
// requires every tests/dist test to fail on an empty build).
// Acceptance: reports/fable-acceptance-dot3.md D9, D10 (cache headers), D6 (crons).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { headersFor, parseHeaders } from './helpers/cloudflare-rules.mjs';
import { wranglerConfig } from './helpers/wrangler-config.mjs';

const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

test('public/_headers attaches no Cache-Control to the two JSON files (only /images/* is immutable)', () => {
  const rules = parseHeaders();
  // Positive control: the site-wide rule must be seen to match, or the check below is empty.
  assert.ok(rules.some((r) => r.pattern === '/*'), 'the site-wide rule exists');
  assert.equal(headersFor('/images/logo.png', rules)['cache-control'], 'public, max-age=31536000, immutable');
  for (const p of ['/build-info.json', '/catalog-public.json']) {
    const h = headersFor(p, rules);
    assert.equal(h['x-content-type-options'], 'nosniff', `${p}: the site-wide rule applies`);
    assert.equal(h['cache-control'], undefined, `${p}: no Cache-Control from _headers`);
  }
});

// `source` in vercel.json headers is a regex-style pattern (`/(.*)`, `/images/(.*)`): use it as
// is. Escaping `.` would turn `(.*)` into `(\.*)` and silently skip the site-wide rule.
const ruleMatches = (source, p) => new RegExp(`^${source}$`).test(p);

test('vercel.json headers (still served on Vercel) set no Cache-Control on the two JSON files', () => {
  // Positive control: the site-wide rule must be seen to match, or the check below is empty.
  assert.ok(ruleMatches('/(.*)', '/build-info.json'), '/(.*) matches /build-info.json');
  assert.ok(ruleMatches('/(.*)', '/catalog-public.json'), '/(.*) matches /catalog-public.json');
  assert.ok(!ruleMatches('/images/(.*)', '/build-info.json'), 'negative control');
  for (const p of ['/build-info.json', '/catalog-public.json']) {
    const matched = (vercel.headers ?? []).filter((rule) => ruleMatches(rule.source, p));
    assert.ok(matched.some((rule) => rule.source === '/(.*)'), `${p}: the site-wide rule is checked`);
    for (const rule of matched) {
      assert.ok(!rule.headers.some((h) => h.key.toLowerCase() === 'cache-control'), `${rule.source} sets Cache-Control on ${p}`);
    }
  }
});

test('crons: two daily Cron Triggers in wrangler.jsonc, none in vercel.json', () => {
  assert.equal(vercel.crons, undefined, 'vercel.json declares no cron (one cron source)');
  const crons = wranglerConfig().triggers.crons;
  assert.deepEqual(crons, ['0 20 * * *', '0 0 * * *']);
  const daily = /^(\d{1,2}) (\d{1,2}) \* \* \*$/;
  for (const c of crons) {
    const m = daily.exec(c);
    assert.ok(m && Number(m[1]) <= 59 && Number(m[2]) <= 23, c);
  }
  assert.equal(daily.test('*/15 * * * *'), false, 'negative control');
});
