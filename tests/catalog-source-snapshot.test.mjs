// Where the catalog comes from (live POS vs committed snapshot) and the public snapshot format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveCatalogSource, loadCatalog } from '../src/lib/catalog/source.ts';
import { buildSnapshot, serializeSnapshot, parseSnapshot } from '../src/lib/catalog/snapshot.ts';
import { projectVariation } from '../src/lib/catalog/projection.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { normalizeName } from '../src/lib/catalog/normalize.ts';
import { CatalogConfigError, PosFetchError } from '../src/lib/catalog/errors.ts';
import { startMockPos } from './helpers/mock-pos-server.mjs';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/pos/variations-tsv-2026-12-01.json', import.meta.url), 'utf8'));
const snapshotFixtureText = readFileSync(new URL('./fixtures/pos/snapshot-fixture.json', import.meta.url), 'utf8');
const fetched = { currency: 'VND', totalEntries: fixture.length, variations: fixture.map((raw) => projectVariation(raw, { currencyDivisor: 1 })) };
const KEY = 'KEY-CANARY-123';

test('source policy: explicit flag wins; production reads POS; everything else reads the snapshot', () => {
  const key = { PANCAKE_POS_SHOP_API_KEY: KEY };
  assert.equal(resolveCatalogSource({ CATALOG_SOURCE: 'live', ...key }).kind, 'live');
  // DEPLOY_ENV=production and VERCEL_ENV=production are the same production switch.
  for (const prod of [{ VERCEL_ENV: 'production' }, { DEPLOY_ENV: 'production' }, { DEPLOY_ENV: 'production', VERCEL_ENV: 'preview' }]) {
    const label = JSON.stringify(prod);
    assert.equal(resolveCatalogSource({ CATALOG_SOURCE: 'snapshot', ...prod, ...key }).kind, 'snapshot', label);
    assert.match(resolveCatalogSource({ CATALOG_SOURCE: 'snapshot', ...prod }).warning ?? '', /production/, label);
    assert.equal(resolveCatalogSource({ ...prod, ...key }).kind, 'live', label);
    assert.throws(() => resolveCatalogSource(prod), (e) => e instanceof CatalogConfigError && e.code === 'missing-api-key', label);
  }
  for (const notProd of [{ VERCEL_ENV: 'preview' }, { DEPLOY_ENV: 'preview' }, { DEPLOY_ENV: 'staging', VERCEL_ENV: 'development' }, {}]) {
    const label = JSON.stringify(notProd);
    const r = resolveCatalogSource({ ...notProd, ...key });
    assert.equal(r.kind, 'snapshot', `${label}: never uses the key`);
    assert.equal(r.warning, undefined, label);
    assert.equal(resolveCatalogSource(notProd).kind, 'snapshot', `${label}: no key needed`);
  }
  assert.throws(() => resolveCatalogSource({ CATALOG_SOURCE: 'live' }), (e) => e instanceof CatalogConfigError && e.code === 'missing-api-key');
  assert.throws(() => resolveCatalogSource({ CATALOG_SOURCE: 'cache' }), CatalogConfigError);
});

test('snapshot keeps only on-sale variations with normalized names and public fields, sorted by id', () => {
  const extra = [
    { ...fetched.variations[0], id: 'fx-hidden', name: 'Ghế ẩn - HL', isHidden: true },
    { ...fetched.variations[1], id: 'fx-locked', name: 'Ghế khoá - BQ', isLocked: true },
  ];
  const snap = buildSnapshot({ ...fetched, variations: [...extra, ...fetched.variations].reverse() });
  assert.equal(snap.schemaVersion, 1);
  assert.equal(snap.currency, 'VND');
  assert.equal(snap.variations.length, 101);
  assert.deepEqual(Object.keys(snap.variations[0]).sort(), ['fields', 'id', 'images', 'name', 'retailPrice']);
  assert.deepEqual(snap.variations.map((v) => v.id), [...snap.variations.map((v) => v.id)].sort());
  const text = serializeSnapshot(snap);
  assert.doesNotMatch(text, /\b(BQ|BTD|HL|PAK)\b|Sao chép|caming|CANARY|fx-hidden|fx-locked|productId|isHidden/);
});

test('committed snapshot-fixture.json equals the snapshot of the TSV fixture (no drift)', () => {
  assert.equal(serializeSnapshot(buildSnapshot(fetched)), snapshotFixtureText);
});

test('a snapshot regroups to the same 29 models and prices as the raw fixture', () => {
  const fromSnapshot = parseSnapshot(snapshotFixtureText);
  const a = groupCatalog(fromSnapshot.variations).models.map((m) => [m.slug, m.priceFrom, m.variationIds.length]);
  const b = groupCatalog(fetched.variations).models.map((m) => [m.slug, m.priceFrom, m.variationIds.length]);
  assert.equal(a.length, 29);
  assert.deepEqual(a, b);
  for (const v of fromSnapshot.variations) assert.equal(normalizeName(v.name), v.name);
});

test('parseSnapshot rejects malformed input', () => {
  for (const bad of ['', '{}', '{"schemaVersion":2,"variations":[]}', '{"schemaVersion":1,"currency":"VND","totalEntries":1,"variations":[{"id":1}]}']) {
    assert.throws(() => parseSnapshot(bad), (e) => e instanceof CatalogConfigError && e.code === 'snapshot-invalid', bad);
  }
});

test('loadCatalog: live reads the mock with the key; production never falls back to the snapshot', async () => {
  const mock = await startMockPos();
  try {
    const env = { CATALOG_SOURCE: 'live', PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_BASE_URL: mock.baseUrl };
    const live = await loadCatalog({ env, readFile: () => snapshotFixtureText });
    assert.equal(live.source, 'live');
    assert.equal(live.catalog.variations.length, 101);
    assert.ok(mock.requests.some((r) => r.query.api_key === KEY), 'positive control: the key reached POS');
  } finally {
    await mock.close();
  }
  const down = await startMockPos({ mode: 'error500' });
  try {
    const env = { VERCEL_ENV: 'production', PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_BASE_URL: down.baseUrl };
    await assert.rejects(loadCatalog({ env, readFile: () => snapshotFixtureText, sleep: async () => {} }), PosFetchError);
  } finally {
    await down.close();
  }
});

test('loadCatalog: a non-allow-listed base URL fails before any request', async () => {
  const mock = await startMockPos();
  try {
    const env = { CATALOG_SOURCE: 'live', PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_BASE_URL: `http://0.0.0.0:${mock.port}/api/v1` };
    await assert.rejects(loadCatalog({ env, readFile: () => snapshotFixtureText }), (e) => e instanceof CatalogConfigError && e.code === 'pos-base-url');
    assert.equal(mock.requests.length, 0);
  } finally {
    await mock.close();
  }
});

test('loadCatalog: snapshot source reads the file; a missing file is a config error', async () => {
  const fromFile = await loadCatalog({ env: {}, readFile: () => snapshotFixtureText });
  assert.equal(fromFile.source, 'snapshot');
  assert.equal(fromFile.catalog.variations.length, 101);
  const missing = () => {
    throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
  };
  await assert.rejects(loadCatalog({ env: {}, readFile: missing }), (e) => e instanceof CatalogConfigError && e.code === 'snapshot-missing');
});
