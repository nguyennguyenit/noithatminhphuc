// Differential property of the two catalog readers (src/lib/catalog/source.ts): the live path
// (POS listing -> pos-client -> projection) and the snapshot path (committed JSON -> parseSnapshot)
// must give the same verdict for the same variation list. The verdict is what the build sees: the
// load is rejected, or the loaded variations with the guard's grouping and issues. A crash
// (TypeError on junk) is a verdict too, so a path that crashes where the other one does not fails
// the property instead of the test run.
//
// One regression test per bug class first, each a counterexample from history:
// - duplicate ids: the snapshot path accepted them while the live path rejected (5cb1032, 8ed8471);
// - junk image entries (non-string, empty): the snapshot path passed them to the guard, which
//   crashed on url.startsWith (5cb1032, 8ed8471);
// - blank strings: an id of spaces passed both paths; an image URL of spaces counted as an image;
// - junk fields (null or number value, non-object entry): the live projection dropped or
//   stringified them, the snapshot path passed them through and grouping crashed on f.value.trim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { CatalogConfigError, PosFetchError } from '../../src/lib/catalog/errors.ts';
import { groupCatalog } from '../../src/lib/catalog/group.ts';
import { checkCatalog } from '../../src/lib/catalog/guard.ts';
import { loadCatalog } from '../../src/lib/catalog/source.ts';
import { propertyOptions } from '../helpers/fast-check-options.mjs';

const MODELS = [
  { slug: 'ghe-test', title: 'Ghế test', category: 'ghe-cafe', subgroup: 'nhua-duc', aliases: { 'ghế test': null } },
  { slug: 'ban-test', title: 'Bàn test', category: 'ban-cafe', subgroup: 'go', aliases: { 'bàn test': 'Gỗ' } },
];
const IMG = 'https://content.pancake.vn/test/a.jpg';

/** One input variation in neutral form; JSON-safe so both readers receive the same bytes. */
const variation = (over = {}) => ({ id: 'v1', name: 'Ghế test', retailPrice: 120_000, fields: [], images: [IMG], ...over });

const toPosRow = (v) => ({ id: v.id, product: { name: v.name }, retail_price: v.retailPrice, fields: v.fields, images: v.images, is_hidden: false, is_locked: false, is_removed: false });
const toSnapshotEntry = (v) => ({ id: v.id, name: v.name, retailPrice: v.retailPrice, fields: v.fields, images: v.images });

async function verdict(load) {
  const crashed = (e) => ({ crashed: `${e?.name}: ${e?.message}` });
  let catalog;
  try {
    ({ catalog } = await load());
  } catch (e) {
    return e instanceof CatalogConfigError || e instanceof PosFetchError ? { rejected: 'load' } : crashed(e);
  }
  try {
    const grouped = groupCatalog(catalog.variations, MODELS);
    const { ok, issues } = checkCatalog({ variations: catalog.variations, grouped, baseline: null, models: MODELS });
    return { ok, issues, variations: catalog.variations, models: grouped.models };
  } catch (e) {
    return crashed(e);
  }
}

function readLive(list) {
  const rows = JSON.parse(JSON.stringify(list.map(toPosRow)));
  const fetchImpl = async () => new Response(JSON.stringify({ success: true, data: rows, total_entries: rows.length, total_pages: rows.length ? 1 : 0 }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
  return verdict(() => loadCatalog({
    env: { CATALOG_SOURCE: 'live', PANCAKE_POS_SHOP_API_KEY: 'k', PANCAKE_POS_CURRENCY: 'VND', PANCAKE_POS_BASE_URL: 'http://127.0.0.1:9/api/v1' },
    readFile: () => { throw new Error('the live path must not read the snapshot'); },
    fetchImpl,
    sleep: async () => {},
  }));
}

function readSnapshot(list) {
  const text = JSON.stringify({ schemaVersion: 1, currency: 'VND', totalEntries: list.length, variations: list.map(toSnapshotEntry) });
  return verdict(() => loadCatalog({ env: { CATALOG_SOURCE: 'snapshot' }, readFile: () => text }));
}

async function bothPaths(list) {
  const [live, snapshot] = await Promise.all([readLive(list), readSnapshot(list)]);
  assert.deepEqual(snapshot, live, 'live and snapshot disagree');
  return live;
}

// ---- one regression per bug class ------------------------------------------------------------
test('duplicate ids: both paths reject the catalog', async () => {
  const result = await bothPaths([variation({ id: 'v1' }), variation({ id: 'v1', name: 'Bàn test' })]);
  assert.deepEqual(result, { rejected: 'load' });
});

test('junk image entries: both paths drop them and keep the real URL', async () => {
  const result = await bothPaths([variation({ images: [null, 7, {}, [], '', IMG] }), variation({ id: 'v2', name: 'Bàn test' })]);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(result.variations[0].images, [IMG]);
});

test('blank strings: an id of spaces rejects the catalog, an image of spaces is not an image', async () => {
  assert.deepEqual(await bothPaths([variation({ id: '  ' }), variation({ id: 'v2', name: 'Bàn test' })]), { rejected: 'load' });
  assert.deepEqual(await bothPaths([variation({ id: '' }), variation({ id: 'v2', name: 'Bàn test' })]), { rejected: 'load' });
  const result = await bothPaths([variation({ images: [' \t', IMG] }), variation({ id: 'v2', name: 'Bàn test' })]);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(result.variations[0].images, [IMG]);
});

test('junk fields: both paths keep only named fields with a value, as text', async () => {
  const fields = [null, { name: 'Size', value: null }, { name: 3, value: 'x' }, { value: 'y' }, { name: 'Size', value: 60 }];
  const result = await bothPaths([variation({ fields }), variation({ id: 'v2', name: 'Bàn test' })]);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(result.variations[0].fields, [{ name: 'Size', value: '60' }]);
});

// ---- the differential property ---------------------------------------------------------------
const arbJunk = fc.constantFrom(null, true, 0, 7, '', ' ', '\t \n', {}, []);
const arbId = fc.oneof(fc.constantFrom('v1', 'v2', 'v3', 'v4'), fc.constantFrom('', ' ', '\t', ' v1'));
const arbName = fc.constantFrom('Ghế test', 'Ghế test BQ', 'Bàn test', 'Bàn  test', '  ', '', 'Ghế khác');
const arbPrice = fc.constantFrom(120_000, 250_000, 5_000, 1.5, 0, null);
const arbField = fc.oneof(
  fc.record({ name: fc.constantFrom('Size', 'Màu', ''), value: fc.oneof(fc.constantFrom('40x60', 'Size 50x90', '  ', 'Đen'), arbJunk) }),
  fc.record({ name: arbJunk, value: fc.constantFrom('x', 'y') }),
  arbJunk,
);
const arbImage = fc.oneof({ weight: 3, arbitrary: fc.constantFrom(IMG, 'https://content.pancake.vn/test/b.jpg') }, fc.constant('https://evil.example/x.jpg'), arbJunk);
const arbVariation = fc.record({
  id: arbId,
  name: arbName,
  retailPrice: arbPrice,
  fields: fc.array(arbField, { maxLength: 3 }),
  images: fc.array(arbImage, { maxLength: 4 }),
});

test('live and snapshot give the same verdict for any variation list (duplicate ids, junk images, blank strings)', async (t) => {
  await fc.assert(
    fc.asyncProperty(fc.array(arbVariation, { maxLength: 6 }), async (list) => {
      await bothPaths(list);
    }),
    propertyOptions(t, { numRuns: 300 }),
  );
});
