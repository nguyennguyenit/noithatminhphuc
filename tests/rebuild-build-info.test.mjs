// /build-info.json (what the live build was made from) and the soft-layer baseline a production
// build reads from it. Acceptance: reports/fable-acceptance-dot3.md D10 (shape, meta), D11 (baseline).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  LIVE_BUILD_INFO_URL,
  createBuildInfo,
  fetchBuildInfo,
  parseBuildInfo,
  parseSnapshotMeta,
  resolveBuildInfoUrl,
} from '../src/lib/catalog/build-info.ts';
import { resolveSoftBaseline } from '../src/lib/catalog/live-baseline.ts';
import { CatalogConfigError } from '../src/lib/catalog/errors.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { baselineFromVariations, checkCatalog } from '../src/lib/catalog/guard.ts';
import { parseSnapshot } from '../src/lib/catalog/snapshot.ts';
import { startLoopback } from './helpers/loopback-server.mjs';

const SNAPSHOT_TEXT = readFileSync(new URL('../src/data/catalog-snapshot.json', import.meta.url), 'utf8');
const SNAPSHOT = parseSnapshot(SNAPSHOT_TEXT);
const SNAPSHOT_BASELINE = baselineFromVariations(SNAPSHOT.variations);
const BAR = 'ghe-bar-90cm';
const KEY = 'KEY-CANARY-123';

/** A valid live build-info built from the committed snapshot, with optional price overrides. */
function liveInfo({ prices = {}, drop = [] } = {}) {
  const models = Object.entries({ ...SNAPSHOT_BASELINE.priceFrom, ...prices })
    .filter(([slug]) => !drop.includes(slug))
    .map(([slug, priceFrom]) => ({ slug, priceFrom }));
  return createBuildInfo({
    builtAt: new Date('2026-12-01T01:00:00.000Z'),
    catalogSource: 'live',
    catalogFetchedAt: '2026-12-01T00:59:00.000Z',
    publicCatalogText: SNAPSHOT_TEXT,
    variationCount: SNAPSHOT_BASELINE.variationCount,
    models,
  });
}

/** POS answers the snapshot catalog with ghe-bar-90cm at `barPrice`; returns the guard codes. */
function guardCodes(baseline, barPrice = 240000) {
  const variations = SNAPSHOT.variations.map((v) => (v.name === 'ghế bar 90cm' ? { ...v, retailPrice: barPrice } : v));
  const grouped = groupCatalog(variations);
  return checkCatalog({ variations, grouped, baseline }).issues.map((i) => `${i.code}: ${i.detail}`);
}

test('the snapshot has one ghe-bar-90cm variation at 240.000 đ (fixture premise)', () => {
  assert.equal(SNAPSHOT.variations.filter((v) => v.name === 'ghế bar 90cm').length, 1);
  assert.equal(SNAPSHOT_BASELINE.priceFrom[BAR], 240000);
  assert.deepEqual(guardCodes(SNAPSHOT_BASELINE), []);
});

test('createBuildInfo: exactly 7 keys, hash of the public catalog bytes, models sorted by slug', () => {
  const info = createBuildInfo({
    builtAt: new Date('2026-12-01T01:02:03.456Z'),
    catalogSource: 'snapshot',
    catalogFetchedAt: '2026-11-30T23:01:00.000Z',
    publicCatalogText: SNAPSHOT_TEXT,
    variationCount: 101,
    models: [{ slug: 'z', priceFrom: 20000, extra: 1 }, { slug: 'a', priceFrom: 10000 }],
  });
  assert.deepEqual(Object.keys(info), ['schemaVersion', 'builtAt', 'catalogSource', 'catalogFetchedAt', 'catalogHash', 'variationCount', 'models']);
  assert.equal(info.schemaVersion, 1);
  assert.equal(info.builtAt, '2026-12-01T01:02:03.456Z');
  assert.equal(info.catalogHash, createHash('sha256').update(SNAPSHOT_TEXT).digest('hex'));
  assert.equal(info.catalogHash, '454428bdb56daee99fc8fda3a5344a5f9bd0f0bc6fcaf96499183cedc5cc8851');
  assert.deepEqual(info.models, [{ slug: 'a', priceFrom: 10000 }, { slug: 'z', priceFrom: 20000 }]);
  assert.deepEqual(parseBuildInfo(JSON.parse(JSON.stringify(info))), info);
});

test('parseBuildInfo rejects empty or malformed shapes (an empty baseline would silently disable the soft layer)', () => {
  const good = JSON.parse(JSON.stringify(liveInfo()));
  assert.ok(parseBuildInfo(good));
  const bad = [
    null, [], 'x',
    { ...good, schemaVersion: 2 },
    { ...good, variationCount: 0, models: [] },
    { ...good, models: [] },
    { ...good, variationCount: 1.5 },
    { ...good, variationCount: 3 },
    { ...good, models: good.models.map((m, i) => (i ? m : { ...m, priceFrom: String(m.priceFrom) })) },
    { ...good, models: good.models.map((m, i) => (i ? m : { ...m, priceFrom: 9999 })) },
    { ...good, models: [...good.models, good.models[0]] },
    { ...good, models: good.models.map((m, i) => (i ? m : { ...m, slug: '' })) },
    { ...good, catalogFetchedAt: 'yesterday' },
    { ...good, builtAt: undefined },
    { ...good, catalogSource: 'cache' },
    { ...good, catalogHash: 'abc' },
  ];
  for (const b of bad) assert.equal(parseBuildInfo(b), null, JSON.stringify(b)?.slice(0, 120));
});

test('snapshot meta: fetchedAt must be an ISO timestamp, otherwise snapshot-invalid', () => {
  assert.equal(parseSnapshotMeta(readFileSync(new URL('../src/data/catalog-snapshot.meta.json', import.meta.url), 'utf8')), '2026-11-30T23:01:00.000Z');
  for (const text of ['', 'nope', '{}', '{"fetchedAt":"yesterday"}', '{"fetchedAt":12}']) {
    assert.throws(() => parseSnapshotMeta(text), (e) => e instanceof CatalogConfigError && e.code === 'snapshot-invalid', text);
  }
});

test('build-info URL: the www constant, or an http loopback stand-in; anything else is a configuration error', () => {
  assert.equal(LIVE_BUILD_INFO_URL, 'https://www.noithatminhphuc.com/build-info.json');
  assert.equal(resolveBuildInfoUrl(undefined), LIVE_BUILD_INFO_URL);
  assert.equal(resolveBuildInfoUrl(''), LIVE_BUILD_INFO_URL);
  assert.equal(resolveBuildInfoUrl(LIVE_BUILD_INFO_URL), LIVE_BUILD_INFO_URL);
  assert.equal(resolveBuildInfoUrl('http://127.0.0.1:9/build-info.json'), 'http://127.0.0.1:9/build-info.json');
  for (const bad of ['https://noithatminhphuc.com/build-info.json', 'http://www.noithatminhphuc.com/build-info.json', 'https://www.noithatminhphuc.com.evil.test/build-info.json', 'https://evil.test/x', 'https://127.0.0.1:9/x', 'nope']) {
    assert.throws(() => resolveBuildInfoUrl(bad), (e) => e instanceof CatalogConfigError && e.code === 'build-info-url', bad);
  }
});

// Read budgets: a server that never answers is cut at HANG_MS so the timeout case stays fast; every
// server that does answer gets ANSWER_MS (fetchBuildInfo's production default), so CPU load from the
// test files running alongside cannot turn a 404 into 'timeout'.
const HANG_MS = 150;
const ANSWER_MS = 5000;
const budgetFor = (reason) => (reason === 'timeout' ? HANG_MS : ANSWER_MS);

test('fetchBuildInfo: reason codes for every way the live file can be unusable', async () => {
  const big = JSON.stringify({ pad: 'x'.repeat(300 * 1024) });
  const cases = [
    [() => ({ status: 404, body: 'not found' }), 'http-404'],
    [() => ({ status: 500, body: 'err' }), 'http-500'],
    [() => ({ status: 307, headers: { location: 'https://evil.test/' } }), 'http-307'],
    [() => ({ status: 200, body: '<html>hi</html>' }), 'not-json'],
    [() => ({ status: 200, body: { schemaVersion: 1 } }), 'invalid-shape'],
    [() => ({ status: 200, body: big }), 'too-large'],
    [() => 'hang', 'timeout'],
    // A slow answer is still an answer: on a busy machine a loopback reply can take longer than the
    // short budget the hang case uses; it must keep its own reason, not turn into 'timeout'.
    [async () => (await sleep(300), { status: 404, body: 'slow' }), 'http-404'],
  ];
  for (const [respond, reason] of cases) {
    const srv = await startLoopback(respond);
    try {
      const r = await fetchBuildInfo({ url: `${srv.origin}/build-info.json`, timeoutMs: budgetFor(reason) });
      assert.deepEqual(r, { ok: false, reason }, reason);
      assert.equal(srv.requests.length, 1);
    } finally {
      await srv.close();
    }
  }
  const network = await fetchBuildInfo({ url: LIVE_BUILD_INFO_URL, fetchImpl: async () => { throw new TypeError('fetch failed'); } });
  assert.deepEqual(network, { ok: false, reason: 'network' });
});

/** Runs resolveSoftBaseline against a loopback live server; returns { baseline, logs, requests }. */
async function baselineWith(respond, { env = {}, source = 'live', timeoutMs = ANSWER_MS } = {}) {
  const srv = await startLoopback(respond);
  const logs = [];
  try {
    const baseline = await resolveSoftBaseline({
      env: { VERCEL_ENV: 'production', BUILD_INFO_URL: `${srv.origin}/build-info.json`, PANCAKE_POS_SHOP_API_KEY: KEY, ...env },
      source,
      snapshotVariations: SNAPSHOT.variations,
      timeoutMs,
      log: (l) => logs.push(l),
    });
    return { baseline, logs, requests: srv.requests };
  } finally {
    await srv.close();
  }
}

test('D11: a valid live build-info is the baseline (one plain GET, no key)', async () => {
  const { baseline, logs, requests } = await baselineWith(() => ({ status: 200, body: liveInfo({ prices: { [BAR]: 180000 } }) }));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].method, 'GET');
  assert.equal(requests[0].path, '/build-info.json');
  assert.equal(requests[0].search, '');
  assert.ok(!JSON.stringify(requests[0]).includes('KEY-CANARY'));
  assert.ok(logs.some((l) => /baseline=build-info/.test(l)), logs.join('\n'));
  assert.equal(baseline.priceFrom[BAR], 180000);
  assert.ok(guardCodes(baseline).some((c) => c.startsWith(`price-jump: ${BAR} from 180000 đ to 240000 đ`)));
  assert.deepEqual(guardCodes(SNAPSHOT_BASELINE), [], 'the same data passes against the snapshot');
});

test('D11: the 30% boundary is measured against the live price (184615 fails, 184616 passes)', async () => {
  const at = async (price) => (await baselineWith(() => ({ status: 200, body: liveInfo({ prices: { [BAR]: price } }) }))).baseline;
  assert.ok(guardCodes(await at(184615)).some((c) => c.startsWith(`price-jump: ${BAR}`)));
  assert.deepEqual(guardCodes(await at(184616)), []);
});

test('D11: a slug missing from live is still compared with the snapshot (never weaker than the snapshot)', async () => {
  const { baseline } = await baselineWith(() => ({ status: 200, body: liveInfo({ drop: [BAR] }) }));
  assert.equal(baseline.priceFrom[BAR], 240000);
  assert.ok(guardCodes(baseline, 400000).some((c) => c.startsWith(`price-jump: ${BAR} from 240000 đ to 400000 đ`)));
});

test('D11: an empty or malformed live file falls back to the snapshot and says why', async () => {
  const good = JSON.parse(JSON.stringify(liveInfo()));
  const bodies = [
    { ...good, variationCount: 0, models: [] },
    { ...good, models: good.models.map((m, i) => (i ? m : { ...m, priceFrom: String(m.priceFrom) })) },
    { ...good, models: [...good.models, good.models[0]] },
    { ...good, schemaVersion: 2 },
  ];
  for (const body of bodies) {
    const { baseline, logs } = await baselineWith(() => ({ status: 200, body }));
    assert.deepEqual(baseline, SNAPSHOT_BASELINE);
    assert.ok(logs.some((l) => l.includes('baseline=snapshot (live build-info: invalid-shape)')), logs.join('\n'));
    assert.ok(guardCodes(baseline, 400000).some((c) => c.startsWith(`price-jump: ${BAR}`)));
  }
});

test('D11: unreadable live file falls back to the snapshot with the reason code, never fails the build', async () => {
  for (const [respond, reason] of [
    [() => ({ status: 404 }), 'http-404'],
    [() => ({ status: 500 }), 'http-500'],
    [() => ({ status: 307, headers: { location: 'https://evil.test/' } }), 'http-307'],
    [() => ({ status: 200, body: '<html></html>' }), 'not-json'],
    [() => 'hang', 'timeout'],
    [() => ({ status: 200, body: 'x'.repeat(300 * 1024) }), 'too-large'],
  ]) {
    const { baseline, logs } = await baselineWith(respond, { timeoutMs: budgetFor(reason) });
    assert.deepEqual(baseline, SNAPSHOT_BASELINE, reason);
    assert.ok(logs.some((l) => l.includes(`baseline=snapshot (live build-info: ${reason})`)), `${reason}: ${logs.join('\n')}`);
  }
});

test('D11: no live read for a snapshot source or a live read outside production', async () => {
  const snap = await baselineWith(() => ({ status: 200, body: liveInfo() }), { source: 'snapshot' });
  assert.equal(snap.baseline, null, 'snapshot source runs the hard layer only, as before');
  assert.equal(snap.requests.length, 0);
  // Neither switch set, or set to anything but "production": the snapshot, without a live read.
  for (const env of [
    { VERCEL_ENV: undefined },
    { VERCEL_ENV: 'preview' },
    { VERCEL_ENV: 'development' },
    { VERCEL_ENV: undefined, DEPLOY_ENV: 'preview' },
    { VERCEL_ENV: undefined, DEPLOY_ENV: 'Production' },
    { VERCEL_ENV: 'preview', DEPLOY_ENV: 'staging' },
  ]) {
    const r = await baselineWith(() => ({ status: 200, body: liveInfo() }), { env });
    assert.deepEqual(r.baseline, SNAPSHOT_BASELINE, JSON.stringify(env));
    assert.equal(r.requests.length, 0, JSON.stringify(env));
  }
});

test('D11: DEPLOY_ENV=production or VERCEL_ENV=production reads the live file', async () => {
  for (const env of [{ VERCEL_ENV: 'production' }, { VERCEL_ENV: undefined, DEPLOY_ENV: 'production' }, { VERCEL_ENV: 'preview', DEPLOY_ENV: 'production' }]) {
    const r = await baselineWith(() => ({ status: 200, body: liveInfo({ prices: { [BAR]: 180000 } }) }), { env });
    assert.equal(r.requests.length, 1, JSON.stringify(env));
    assert.equal(r.baseline.priceFrom[BAR], 180000, JSON.stringify(env));
  }
});

test('D11: an invalid BUILD_INFO_URL is a configuration error with zero requests', async () => {
  let calls = 0;
  await assert.rejects(
    resolveSoftBaseline({
      env: { VERCEL_ENV: 'production', BUILD_INFO_URL: 'https://evil.test/build-info.json' },
      source: 'live',
      snapshotVariations: SNAPSHOT.variations,
      fetchImpl: async () => { calls++; return new Response('{}'); },
      log: () => {},
    }),
    (e) => e instanceof CatalogConfigError && e.code === 'build-info-url',
  );
  assert.equal(calls, 0);
});
