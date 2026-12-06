// The shop sells no outdoor furniture: the "Bàn ghế ngoài trời" category (never mapped to a model,
// an empty noindex page linked from every menu) is gone from the taxonomy, the menus and the shop
// type advice; its URLs 301 to /san-pham/ (tests/cloudflare-static-rules.test.mjs,
// tests/vercel-redirects.test.mjs; the built site: tests/dist/dist-catalog.test.mjs).
// If POS ever returns an outdoor product, no model alias knows its name: it is `unmapped`, the guard
// fails the build and the live deployment stays as it is. Selling it needs a PR that adds a model
// alias and a category (src/lib/catalog/model-map.ts, taxonomy.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Namespace imports: on a tree that still has the category this test fails on its assertions.
import * as taxonomy from '../src/lib/catalog/taxonomy.ts';
import * as navigation from '../src/lib/navigation.ts';
import { shopTypes } from '../src/config/shop-types.ts';
import { MODEL_MAP } from '../src/lib/catalog/model-map.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { checkCatalog, baselineFromVariations } from '../src/lib/catalog/guard.ts';
import { projectVariation } from '../src/lib/catalog/projection.ts';

const OUTDOOR = 'ban-ghe-ngoai-troi';

test('the outdoor category is not in the taxonomy, the menus or the shop type picks', () => {
  assert.deepEqual([...taxonomy.CATEGORY_ORDER], ['ghe-cafe', 'ban-cafe', 'xe-quay-cafe', 'phu-kien']);
  assert.equal(Object.hasOwn(taxonomy.CATEGORIES, OUTDOOR), false);
  assert.equal('OUTDOOR_CATEGORY_SLUG' in taxonomy, false);
  const hrefs = [...navigation.MENU_LINKS.map((l) => l.href), ...shopTypes.flatMap((s) => s.picks.map((p) => p.href))];
  assert.ok(hrefs.length >= 10, `positive control: ${hrefs.length} links`);
  assert.deepEqual(hrefs.filter((h) => h.includes(OUTDOOR)), []);
  assert.deepEqual(navigation.CAFE_MENU_PRIORITY.filter((s) => s === OUTDOOR), []);
  const advice = JSON.stringify(shopTypes);
  assert.doesNotMatch(advice, /bàn ghế (cafe )?ngoài trời/iu, 'no advice to buy an outdoor line the shop does not sell');
  for (const model of MODEL_MAP) assert.ok(taxonomy.CATEGORY_ORDER.includes(model.category), `${model.slug}: ${model.category}`);
});

test('an outdoor product arriving from POS is unmapped and fails the build guard (no page appears)', () => {
  const fixture = JSON.parse(readFileSync(new URL('./fixtures/pos/variations-tsv-2026-12-01.json', import.meta.url), 'utf8'));
  const variations = fixture.map((raw) => projectVariation(raw, { currencyDivisor: 1 }));
  const baseline = baselineFromVariations(variations);
  const outdoor = { ...variations[0], id: 'outdoor-1', name: 'Bàn ghế ngoài trời sân vườn' };
  const list = [...variations, outdoor];
  const grouped = groupCatalog(list);
  assert.deepEqual(grouped.unmapped.map((v) => v.id), ['outdoor-1']);
  assert.equal(grouped.models.some((m) => m.variationIds.includes('outdoor-1')), false);
  const result = checkCatalog({ variations: list, grouped, baseline });
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => i.code === 'unmapped' && i.detail.includes('bàn ghế ngoài trời sân vườn')), JSON.stringify(result.issues));
});
