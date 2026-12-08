// Ghế xếp is not a POS name. The landing lists models whose catalog category and subgroup
// are the folding-chair pair (ghe-cafe / camping). A title containing "xếp" is not enough,
// and the product URL stays on the model's own category.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOLDING_CHAIR_PATH, FOLDING_CHAIR_SUBGROUPS, foldingChairModels, isFoldingChair } from '../src/lib/catalog/folding-chairs.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { MODEL_MAP } from '../src/lib/catalog/model-map.ts';
import { productPath } from '../src/lib/catalog/public-urls.ts';
import { parseSnapshot } from '../src/lib/catalog/snapshot.ts';
import { CATEGORIES } from '../src/lib/catalog/taxonomy.ts';

const snapshot = parseSnapshot(readFileSync(new URL('../src/data/catalog-snapshot.json', import.meta.url), 'utf8'));
const { models } = groupCatalog(snapshot.variations);

test('the committed snapshot maps ghế xếp only from the camping subgroup', () => {
  for (const group of FOLDING_CHAIR_SUBGROUPS) {
    assert.ok(CATEGORIES[group.category].subgroups.some((s) => s.slug === group.subgroup), `${group.category}/${group.subgroup}`);
  }
  const folding = foldingChairModels(models);
  assert.deepEqual(folding.map((m) => m.slug), ['ghe-camping']);
  assert.equal(folding[0].category, 'ghe-cafe');
  assert.equal(folding[0].subgroup, 'camping');
  assert.equal(folding[0].priceFrom, 155000);
  assert.equal(folding[0].variationIds.length, 8);
  assert.equal(productPath(folding[0]), '/san-pham/ghe-cafe/ghe-camping/');
  assert.equal(FOLDING_CHAIR_PATH, '/san-pham/ghe-xep/');
  const campingNames = snapshot.variations.filter((v) => v.name.startsWith('ghế camping')).map((v) => v.name);
  assert.deepEqual([...new Set(campingNames)].sort(), ['ghế camping', 'ghế camping màu sáng', 'ghế camping size l']);
});

test('a title that says xếp is not a folding chair unless the subgroup field says so', () => {
  const impostor = { category: 'ghe-cafe', subgroup: 'nhua-duc', title: 'Ghế xếp giả', slug: 'ghe-xep-gia' };
  assert.equal(isFoldingChair(impostor), false);
  assert.deepEqual(foldingChairModels([impostor, ...models]).map((m) => m.slug), ['ghe-camping']);
  assert.ok(MODEL_MAP.some((m) => m.subgroup === 'camping' && m.category === 'ghe-cafe'));
  assert.equal(MODEL_MAP.filter((m) => isFoldingChair(m)).length, 1);
});
