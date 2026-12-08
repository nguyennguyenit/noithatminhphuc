// Grouping 101 spike variations into 29 public models. Expected slugs, prices and variation
// counts are written out here (from the plan table), never read back from model-map.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectVariation } from '../src/lib/catalog/projection.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { productPath } from '../src/lib/catalog/public-urls.ts';
import { MODEL_MAP } from '../src/lib/catalog/model-map.ts';
import { CATEGORIES } from '../src/lib/catalog/taxonomy.ts';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/pos/variations-tsv-2026-12-01.json', import.meta.url), 'utf8'));
const variations = fixture.map((raw) => projectVariation(raw, { currencyDivisor: 1 }));
const byDisplayId = Object.fromEntries(fixture.map((raw, i) => [raw.display_id, variations[i]]));

// slug: [category, priceFrom, variation count]
const EXPECTED = {
  'ghe-cnc': ['ghe-cafe', 130000, 5],
  'ghe-cnc-lo-oval': ['ghe-cafe', 145000, 2],
  'ghe-la': ['ghe-cafe', 115000, 4],
  'ghe-kim-cuong': ['ghe-cafe', 135000, 3],
  'ghe-1-manh': ['ghe-cafe', 150000, 2],
  'ghe-3-manh': ['ghe-cafe', 155000, 3],
  'ghe-3-manh-ong-vuong': ['ghe-cafe', 150000, 3],
  'ghe-sport': ['ghe-cafe', 185000, 2],
  'ghe-inox-cao-luoi': ['ghe-cafe', 108000, 4],
  'ghe-inox-cao-vai': ['ghe-cafe', 105000, 5],
  'ghe-inox-thap-luoi': ['ghe-cafe', 100000, 4],
  'ghe-inox-lung-thap-vai': ['ghe-cafe', 95000, 3],
  'ghe-lo-xo-cao': ['ghe-cafe', 115000, 4],
  'ghe-lo-xo-cao-co-tay-tua': ['ghe-cafe', 160000, 2],
  'ghe-lo-xo-thap': ['ghe-cafe', 105000, 4],
  'ghe-ban-luoi': ['ghe-cafe', 140000, 4],
  'ghe-ban-luoi-vuong-chu-thap': ['ghe-cafe', 155000, 1],
  'ghe-ban-nem': ['ghe-cafe', 150000, 3],
  'ghe-camping': ['ghe-cafe', 155000, 8],
  'ghe-sat-vai-bo': ['ghe-cafe', 105000, 4],
  'ghe-bar-90cm': ['ghe-cafe', 240000, 1],
  'ban-tra-chanh': ['ban-cafe', 88000, 5],
  'ban-cnc': ['ban-cafe', 115000, 4],
  'ban-cnc-canh-vuong': ['ban-cafe', 145000, 6],
  'ban-la': ['ban-cafe', 115000, 5],
  'ban-gia-day': ['ban-cafe', 135000, 4],
  'ban-da-giac': ['ban-cafe', 155000, 2],
  'xe-quay-cafe': ['xe-quay-cafe', 2972000, 2],
  'luoi-ghe-lo-xo-cao': ['phu-kien', 55000, 2],
};

test('101 variations -> 29 models, 21/6/1/1 per category, each variation exactly once', () => {
  const { models, unmapped } = groupCatalog(variations);
  assert.deepEqual(unmapped, []);
  assert.equal(models.length, 29);
  const perCategory = {};
  for (const m of models) perCategory[m.category] = (perCategory[m.category] ?? 0) + 1;
  assert.deepEqual(perCategory, { 'ghe-cafe': 21, 'ban-cafe': 6, 'xe-quay-cafe': 1, 'phu-kien': 1 });
  const ids = models.flatMap((m) => m.variationIds);
  assert.equal(ids.length, 101);
  assert.equal(new Set(ids).size, 101);
  assert.deepEqual(
    Object.fromEntries(models.map((m) => [m.slug, [m.category, m.priceFrom, m.variationIds.length]])),
    EXPECTED,
  );
});

test('map invariants: unique kebab slugs, no alias in two models, categories and subgroups exist', () => {
  const slugs = MODEL_MAP.map((m) => m.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const slug of slugs) assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  const aliases = MODEL_MAP.flatMap((m) => Object.keys(m.aliases));
  assert.equal(new Set(aliases).size, aliases.length);
  for (const m of MODEL_MAP) {
    assert.ok(CATEGORIES[m.category], m.slug);
    assert.ok(CATEGORIES[m.category].subgroups.some((g) => g.slug === m.subgroup), `${m.slug} subgroup ${m.subgroup}`);
  }
});

test('public titles and option labels never show supplier codes, copy prefixes or misspellings', () => {
  for (const m of groupCatalog(variations).models) {
    for (const text of [m.title, ...m.options.map((o) => o.label)]) {
      assert.doesNotMatch(text, /\b(BQ|BTD|HL|PAK)\b|Sao chép|caming/i, `${m.slug}: ${text}`);
    }
  }
});

test('A9: exactly 5 models have options (hand-written golden); the other 24 have none', () => {
  const models = groupCatalog(variations).models;
  const withOptions = Object.fromEntries(models.filter((m) => m.options.length).map((m) => [m.slug, m.options.map((o) => [o.label, o.priceFrom])]));
  assert.deepEqual(withOptions, {
    'ghe-3-manh': [['Đen', 155000], ['Xám', 160000]],
    'ghe-ban-luoi': [['Tiêu chuẩn', 140000], ['Màu trắng', 140000]],
    'ghe-camping': [['Tiêu chuẩn', 155000], ['Màu sáng', 155000], ['Size L', 175000]],
    'ban-gia-day': [['Tiêu chuẩn', 135000], ['Màu lạ (cam, xanh, trắng, hồng)', 145000]],
    'ban-cnc-canh-vuong': [['40x60', 145000], ['50x70', 190000], ['50x90', 270000]],
  });
  assert.equal(models.filter((m) => m.options.length === 0).length, 24);
});

test('A9: model images are the union of its variations, deduplicated (HL-GCF019 has 2 images)', () => {
  const kimCuong = groupCatalog(variations).models.find((m) => m.slug === 'ghe-kim-cuong');
  assert.equal(kimCuong.images.length, 4);
  assert.equal(new Set(kimCuong.images).size, 4);
});

test('A9: the result does not depend on the order POS returns rows in', () => {
  const expected = groupCatalog(variations);
  const reversed = groupCatalog([...variations].reverse());
  const interleaved = groupCatalog([...variations.filter((_, i) => i % 2), ...variations.filter((_, i) => i % 2 === 0)]);
  assert.deepEqual(reversed, expected);
  assert.deepEqual(interleaved, expected);
});

test('an unknown name is reported as unmapped, never dropped silently or turned into a page', () => {
  const stranger = { ...variations[0], id: 'fx-new', name: 'Ghế mới toanh - BQ' };
  const { models, unmapped } = groupCatalog([...variations, stranger]);
  assert.deepEqual(unmapped.map((v) => v.id), ['fx-new']);
  assert.equal(models.length, 29);
});

test('hidden, locked or removed variations are neither grouped nor unmapped', () => {
  const off = (v, flags) => ({ ...v, ...flags });
  const input = variations.map((v) =>
    v.id === byDisplayId['HL-GCF021'].id ? off(v, { isHidden: true })
      : v.id === byDisplayId['BQ-GCF020'].id ? off(v, { isLocked: true })
        : v.id === byDisplayId['HL-GCF020'].id ? off(v, { isRemoved: true }) : v);
  const ghostly = { ...variations[0], id: 'fx-ghost', name: 'Tên lạ đã ẩn', isHidden: true };
  const { models, unmapped } = groupCatalog([...input, ghostly]);
  assert.deepEqual(unmapped, []);
  const slugs = models.map((m) => m.slug);
  assert.ok(!slugs.includes('ghe-bar-90cm'), 'only variation hidden -> no page');
  assert.ok(!slugs.includes('ghe-sport'), 'both sport variations off -> no page');
});

test('the 4 variations without a POS category still map by name', () => {
  const models = groupCatalog(variations).models;
  const owner = (displayId) => models.find((m) => m.variationIds.includes(byDisplayId[displayId].id))?.slug;
  assert.equal(owner('HL-XECAFE01'), 'xe-quay-cafe');
  assert.equal(owner('XECAFE01'), 'xe-quay-cafe');
  assert.equal(owner('PAK-BCF003'), 'ban-la');
  assert.equal(owner('PAK-BCF002'), 'ban-tra-chanh');
});

test('size field values from POS show without their "Size"/"size" prefix (real data, B20)', () => {
  const cnc = variations.filter((v) => groupCatalog([v]).models[0]?.slug === 'ban-cnc-canh-vuong');
  const real = { 145000: 'Size 40x60', 190000: 'Size 50x70', 270000: 'size 50x90' };
  const input = variations.map((v) => (cnc.includes(v) ? { ...v, fields: [{ name: 'Kích cỡ', value: real[v.retailPrice] ?? v.fields[0].value }] } : v));
  const model = groupCatalog(input).models.find((m) => m.slug === 'ban-cnc-canh-vuong');
  assert.deepEqual(model.options.map((o) => [o.label, o.priceFrom]), [['40x60', 145000], ['50x70', 190000], ['50x90', 270000]]);
  const camping = groupCatalog(input).models.find((m) => m.slug === 'ghe-camping');
  assert.ok(camping.options.some((o) => o.label === 'Size L'), 'alias labels keep their wording');
});

test('a model definition that still carries a supplier suffix is published without it', () => {
  const base = variations[0];
  const rows = [
    { ...base, id: 'fx-suffix-a', name: 'Ghế camping - BQ', retailPrice: 155000, fields: [] },
    { ...base, id: 'fx-suffix-b', name: 'Ghế camping màu sáng - HL', retailPrice: 175000, fields: [] },
  ];
  const [model] = groupCatalog(rows, [{
    slug: 'ghe-camping-hl',
    title: 'Ghế Camping - PAK',
    category: 'ghe-cafe-btd',
    subgroup: 'camping',
    aliases: { 'ghế camping': 'Size L - BQ', 'ghế camping màu sáng': 'Màu sáng - PAK' },
  }]).models;
  assert.equal(model.title, 'Ghế Camping');
  assert.equal(model.slug, 'ghe-camping');
  assert.equal(model.category, 'ghe-cafe');
  assert.deepEqual(model.options.map((o) => o.label), ['Size L', 'Màu sáng']);
  assert.equal(productPath(model), '/san-pham/ghe-cafe/ghe-camping/');
});
