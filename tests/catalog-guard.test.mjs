// Build guard: every failure mode the brief lists must fail the build (exit != 0 later).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectVariation } from '../src/lib/catalog/projection.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { checkCatalog, baselineFromVariations } from '../src/lib/catalog/guard.ts';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/pos/variations-tsv-2026-12-01.json', import.meta.url), 'utf8'));
const variations = fixture.map((raw) => projectVariation(raw, { currencyDivisor: 1 }));
const baseline = baselineFromVariations(variations);

const codes = (vs, base = baseline) => checkCatalog({ variations: vs, grouped: groupCatalog(vs), baseline: base }).issues.map((i) => i.code);
const withPrice = (vs, slugIds, price) => vs.map((v) => (slugIds.includes(v.id) ? { ...v, retailPrice: price } : v));
const idsOf = (slug) => groupCatalog(variations).models.find((m) => m.slug === slug).variationIds;

test('the fixture against its own baseline passes', () => {
  const result = checkCatalog({ variations, grouped: groupCatalog(variations), baseline });
  assert.deepEqual(result.issues, []);
  assert.equal(result.ok, true);
  assert.equal(baseline.variationCount, 101);
  assert.equal(baseline.priceFrom['xe-quay-cafe'], 2972000);
});

test('empty catalog fails', () => {
  assert.ok(codes([]).includes('empty'));
});

test('missing required fields fail, one code per field', () => {
  const v = variations[3];
  for (const broken of [{ id: '' }, { name: '' }, { retailPrice: null }, { retailPrice: 0 }, { images: [] }]) {
    const list = variations.map((x) => (x === v ? { ...v, ...broken } : x));
    assert.ok(codes(list).includes('missing-field'), JSON.stringify(broken));
  }
});

test('an unmapped name fails and is named in the detail', () => {
  const list = [...variations, { ...variations[0], id: 'fx-new', name: 'Ghế mới toanh - BQ' }];
  const result = checkCatalog({ variations: list, grouped: groupCatalog(list), baseline });
  const issue = result.issues.find((i) => i.code === 'unmapped');
  assert.ok(issue);
  assert.match(issue.detail, /ghế mới toanh/);
  assert.ok(!issue.detail.includes(' BQ'), 'detail shows the normalized name, not the supplier code');
});

test('a mapped model with no variation on sale fails (page would 404)', () => {
  const list = variations.filter((v) => !idsOf('ghe-bar-90cm').includes(v.id));
  assert.ok(codes(list).includes('model-missing'));
  assert.ok(codes(list, null).includes('model-missing'), 'independent of the baseline');
});

test('A10 variation-drop: count*100 < baseline*80 fails; with baseline 101, 81 passes and 80 fails', () => {
  const onSale = (n) => variations.map((v, i) => (i < n ? v : { ...v, isHidden: true }));
  const base101 = { ...baseline, variationCount: 101 };
  assert.ok(!codes(onSale(81), base101).includes('variation-drop'), '81 of 101');
  assert.ok(codes(onSale(80), base101).includes('variation-drop'), '80 of 101');
});

test('A10 price-jump: |now - base| * 100 > base * 30, both directions; base 100.000', () => {
  const ids = idsOf('ghe-sport');
  const base = { ...baseline, priceFrom: { ...baseline.priceFrom, 'ghe-sport': 100000 } };
  const jump = (price) => codes(withPrice(variations, ids, price), base).includes('price-jump');
  assert.equal(jump(130000), false);
  assert.equal(jump(130001), true);
  assert.equal(jump(70000), false);
  assert.equal(jump(69999), true);
});

test('A10: a model missing from the baseline is not price-checked; a baseline slug no longer mapped is ignored', () => {
  const { 'ghe-sport': _dropped, ...rest } = baseline.priceFrom;
  const base = { ...baseline, priceFrom: { ...rest, 'ghe-da-bo': 50000 } };
  assert.deepEqual(codes(withPrice(variations, idsOf('ghe-sport'), 500000), base), []);
});

test('A10 price-too-low is hard: 9.999 fails, 10.000 passes, also without a baseline', () => {
  const ids = idsOf('luoi-ghe-lo-xo-cao');
  assert.ok(codes(withPrice(variations, ids, 9999), null).includes('price-too-low'));
  assert.ok(!codes(withPrice(variations, ids, 10000), null).includes('price-too-low'));
});

test('A10: a price that is not whole VND after the divisor is a missing field', () => {
  assert.ok(codes(withPrice(variations, idsOf('ghe-sport'), 185000.5), null).includes('missing-field'));
});

test('A8: an unexpected status flag value fails with bad-field', () => {
  const list = variations.map((v, i) => (i === 2 ? { ...v, badFields: ['is_locked'] } : v));
  const result = checkCatalog({ variations: list, grouped: groupCatalog(list), baseline });
  assert.deepEqual(result.issues.map((i) => i.code), ['bad-field']);
  assert.match(result.issues[0].detail, /is_locked/);
});

test('without a baseline only the hard layer runs', () => {
  assert.deepEqual(codes(variations, null), []);
});

test('an image outside https://content.pancake.vn/ fails the build (the CSP allows only that host)', () => {
  const v = variations[5];
  for (const image of ['https://cdn.example.com/a.jpg', 'http://content.pancake.vn/a.jpg', 'https://content.pancake.vn.evil.test/a.jpg', '//content.pancake.vn/a.jpg']) {
    const list = variations.map((x) => (x === v ? { ...v, images: [...v.images, image] } : x));
    assert.ok(codes(list).includes('bad-field'), image);
  }
  const hidden = variations.map((x) => (x === v ? { ...v, isHidden: true, images: ['https://cdn.example.com/a.jpg'] } : x));
  assert.ok(!codes(hidden).includes('bad-field'), 'variations not on sale are never published');
});

test('a POS image URL with srcset-breaking characters (comma, whitespace, controls) fails the build', () => {
  const v = variations[5];
  const base = v.images[0];
  for (const image of [`${base} 320w, https://www.googletagmanager.com/pixel.png`, `${base},https://www.googletagmanager.com/pixel.png`, `${base}\t`, `${base}\u001e`, 'https://content.pancake.vn/2-25//2025/a.jpg']) {
    const list = variations.map((x) => (x === v ? { ...v, images: [image] } : x));
    assert.ok(codes(list).includes('bad-field'), JSON.stringify(image));
  }
});


test('a POS image URL with named HTML entities (&comma;, &Tab;, &sol;) fails the build', () => {
  const v = variations[5];
  const base = v.images[0];
  for (const image of [
    `${base}&comma;&Tab;https:&sol;&sol;www.googletagmanager.com&sol;pixel.png`,
    `${base}&Tab;320w&comma;&Tab;https:&sol;&sol;www.googletagmanager.com&sol;pixel.png`,
    `${base}&sol;x.png`,
    `${base}&Tab;320w&comma;&Tab;https:&sol;&sol;www.googletagmanager.com&sol;pixel.png`,
  ]) {
    const list = variations.map((x) => (x === v ? { ...v, images: [image] } : x));
    assert.ok(codes(list).includes('bad-field'), image);
  }
});
