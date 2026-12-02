// Rebuild batch output: /catalog-public.json and /build-info.json from a snapshot build, the three
// on-demand API routes, and the crons (wrangler.jsonc, none in vercel.json). Constants are written by hand.
// Acceptance: reports/fable-acceptance-dot3.md D9, D10, D17 (D6 crons).
// Run: env -u PANCAKE_POS_SHOP_API_KEY pnpm build && pnpm test:dist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { REPO, STATIC, assertFreshBuild, page, staticFiles } from './dist-helpers.mjs';
import { headersFor, parseHeaders, redirectFor } from '../helpers/cloudflare-rules.mjs';
import { BUILD_STAMP_FILE, STATIC_DIR, onDemandRoutes } from '../helpers/build-output.mjs';
import { SECURITY_HEADERS } from '../../src/lib/http/security-headers.ts';
import { wranglerConfig } from '../helpers/wrangler-config.mjs';

assertFreshBuild();

const SNAPSHOT_SHA256 = '454428bdb56daee99fc8fda3a5344a5f9bd0f0bc6fcaf96499183cedc5cc8851';
const SNAPSHOT_BYTES = 28361;
// slug -> "từ" price, snapshot of 2026-12-01 (same constants as dist-catalog EXPECTED)
const PRICE_FROM = {
  'ban-cnc': 115000, 'ban-cnc-canh-vuong': 145000, 'ban-da-giac': 155000, 'ban-gia-day': 135000, 'ban-la': 115000,
  'ban-tra-chanh': 88000, 'ghe-1-manh': 150000, 'ghe-3-manh': 155000, 'ghe-3-manh-ong-vuong': 150000,
  'ghe-ban-luoi': 140000, 'ghe-ban-luoi-vuong-chu-thap': 155000, 'ghe-ban-nem': 150000, 'ghe-bar-90cm': 240000,
  'ghe-camping': 155000, 'ghe-cnc': 130000, 'ghe-cnc-lo-oval': 145000, 'ghe-inox-cao-luoi': 108000,
  'ghe-inox-cao-vai': 105000, 'ghe-inox-lung-thap-vai': 95000, 'ghe-inox-thap-luoi': 100000, 'ghe-kim-cuong': 135000,
  'ghe-la': 115000, 'ghe-lo-xo-cao': 115000, 'ghe-lo-xo-cao-co-tay-tua': 160000, 'ghe-lo-xo-thap': 105000,
  'ghe-sat-vai-bo': 105000, 'ghe-sport': 185000, 'luoi-ghe-lo-xo-cao': 55000, 'xe-quay-cafe': 2972000,
};
const API_ROUTES = ['/api/pos-webhook', '/api/rebuild-cron', '/api/freshness-cron'];

const publicBytes = readFileSync(path.join(STATIC, 'catalog-public.json'));
const info = JSON.parse(readFileSync(path.join(STATIC, 'build-info.json'), 'utf8'));
const vercel = JSON.parse(readFileSync(path.join(REPO, 'vercel.json'), 'utf8'));

test('hand-written constants cover the 29 models', () => {
  assert.equal(Object.keys(PRICE_FROM).length, 29);
  assert.deepEqual(info.models.map((m) => m.slug), Object.keys(PRICE_FROM).sort());
});

test('/catalog-public.json is byte-identical to the committed snapshot (snapshot build)', () => {
  assert.equal(publicBytes.length, SNAPSHOT_BYTES);
  assert.equal(createHash('sha256').update(publicBytes).digest('hex'), SNAPSHOT_SHA256);
  assert.ok(publicBytes.equals(readFileSync(path.join(REPO, 'src/data/catalog-snapshot.json'))));
  const data = JSON.parse(publicBytes.toString('utf8'));
  assert.deepEqual(Object.keys(data), ['schemaVersion', 'currency', 'totalEntries', 'variations']);
  for (const v of data.variations) assert.deepEqual(Object.keys(v), ['id', 'name', 'retailPrice', 'fields', 'images']);
});

test('/catalog-public.json passes the catalog CLI check', () => {
  const out = execFileSync(process.execPath, ['scripts/catalog.mjs', 'check', '--snapshot', path.join(STATIC, 'catalog-public.json')], {
    cwd: REPO,
    env: { PATH: process.env.PATH, HOME: process.env.HOME },
    encoding: 'utf8',
  });
  assert.match(out, /variations=101 on-sale=101 models=29/);
});

test('/build-info.json: exactly 7 keys with the snapshot values', () => {
  assert.deepEqual(Object.keys(info), ['schemaVersion', 'builtAt', 'catalogSource', 'catalogFetchedAt', 'catalogHash', 'variationCount', 'models']);
  assert.equal(info.schemaVersion, 1);
  assert.equal(info.catalogSource, 'snapshot');
  assert.equal(info.catalogFetchedAt, '2026-11-30T23:01:00.000Z');
  assert.equal(info.catalogHash, SNAPSHOT_SHA256);
  assert.equal(info.catalogHash, createHash('sha256').update(publicBytes).digest('hex'));
  assert.equal(info.variationCount, 101);
  assert.match(info.builtAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  const built = Date.parse(info.builtAt);
  const builtMtime = statSync(path.join(REPO, BUILD_STAMP_FILE)).mtimeMs;
  assert.ok(built >= builtMtime - 10 * 60 * 1000 && built <= Date.now(), info.builtAt);
});

test('/build-info.json models: sorted by slug, prices equal the hand-written constants and each page', () => {
  const slugs = info.models.map((m) => m.slug);
  assert.deepEqual(slugs, [...slugs].sort());
  for (const m of info.models) {
    assert.deepEqual(Object.keys(m), ['slug', 'priceFrom']);
    assert.equal(m.priceFrom, PRICE_FROM[m.slug], m.slug);
  }
  const productPages = staticFiles().filter((f) => /^san-pham\/[^/]+\/[^/]+\/index\.html$/.test(f));
  assert.equal(productPages.length, 29);
  for (const f of productPages) {
    const slug = f.split('/')[2];
    const own = page(f).querySelectorAll('[data-price-from]').filter((el) => !el.closest('a')).map((el) => Number(el.getAttribute('data-price-from')));
    assert.deepEqual([...new Set(own)], [info.models.find((m) => m.slug === slug)?.priceFrom], f);
  }
});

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

test('the three API routes are served on demand by the Worker, none as a static file', () => {
  const onDemand = onDemandRoutes();
  const endpoints = onDemand.filter((r) => r.type === 'endpoint').map((r) => r.route);
  for (const p of API_ROUTES) assert.ok(endpoints.includes(p), `${p} is an on-demand endpoint of the Worker manifest`);
  assert.ok(onDemand.some((r) => r.route === '/lien-he' && r.type === 'page'), 'positive control: /lien-he is on demand');
  assert.ok(!onDemand.some((r) => r.route === '/'), 'negative control: the home page is prerendered');
  assert.deepEqual(staticFiles().filter((f) => f.startsWith('api/')), []);
});

test('dist/.assetsignore (the file wrangler reads) keeps the Worker bundle out of the assets', () => {
  const names = readFileSync(path.join(REPO, STATIC_DIR, '.assetsignore'), 'utf8').split('\n').map((l) => l.trim());
  assert.ok(names.includes('_worker.js'), names.join(','));
  assert.ok(names.includes('_routes.json'), names.join(','));
});

test('every on-demand route of the build gets the public/_headers security headers and no redirect', () => {
  // Same check as tests/security-headers.test.mjs, on the routes the built manifest lists, so a new
  // on-demand route (e.g. /api/lead) is covered without editing a list.
  const expected = Object.fromEntries(SECURITY_HEADERS.map(([k, v]) => [k.toLowerCase(), v]));
  const routes = onDemandRoutes().map((r) => r.route);
  assert.ok(routes.length >= 4, routes.join(','));
  for (const route of routes) {
    assert.deepEqual(headersFor(route), expected, route);
    assert.equal(redirectFor(route), null, route);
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
