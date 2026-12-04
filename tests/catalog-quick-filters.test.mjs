// Quick filters match a model by its catalog category and subgroup, never by its title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesQuickFilters, quickFilterKey, quickFilters } from '../src/lib/catalog-quick-filters.ts';
import { MODEL_MAP } from '../src/lib/catalog/model-map.ts';

const gheInox = { title: 'Ghế inox thấp - lưới', category: 'ghe-cafe', subgroup: 'inox' };
// A table whose title says "inox" and "xếp gọn" but whose subgroup is a table subgroup.
const banInox = { title: 'Bàn inox xếp gọn', category: 'ban-cafe', subgroup: 'nhua' };
const gheNhua = { title: 'Ghế xếp gọn', category: 'ghe-cafe', subgroup: 'nhua-duc' };

test('the "Ghế inox" chip keeps chairs of the inox subgroup and never "Bàn inox"', () => {
  const chip = quickFilters([gheInox, banInox, gheNhua]).find((f) => f.label === 'Ghế inox');
  assert.ok(chip, 'a "Ghế inox" chip exists when an inox chair is listed');
  assert.equal(chip.key, 'ghe-cafe/inox');
  assert.equal(matchesQuickFilters(quickFilterKey(gheInox), [chip.key]), true);
  assert.equal(matchesQuickFilters(quickFilterKey(banInox), [chip.key]), false);
  assert.equal(matchesQuickFilters(quickFilterKey(gheNhua), [chip.key]), false);
});

test('words in the title never decide a match ("xếp gọn" in a table title)', () => {
  const chips = quickFilters([gheInox, banInox, gheNhua]);
  const nhuaDuc = chips.find((f) => f.key === 'ghe-cafe/nhua-duc');
  assert.ok(nhuaDuc);
  assert.equal(matchesQuickFilters(quickFilterKey(banInox), [nhuaDuc.key]), false);
  assert.equal(matchesQuickFilters(quickFilterKey(gheNhua), [nhuaDuc.key]), true);
});

test('no active chip shows everything; several chips are a union', () => {
  assert.equal(matchesQuickFilters(quickFilterKey(banInox), []), true);
  assert.equal(matchesQuickFilters(quickFilterKey(banInox), ['ghe-cafe/inox', 'ban-cafe/nhua']), true);
});

test('chips exist only for subgroups that have models, in taxonomy order, with their counts', () => {
  const chips = quickFilters(MODEL_MAP);
  assert.ok(chips.length > 1);
  for (const chip of chips) {
    const members = MODEL_MAP.filter((m) => quickFilterKey(m) === chip.key);
    assert.equal(chip.count, members.length, chip.key);
    assert.ok(chip.count > 0, chip.key);
  }
  assert.deepEqual(chips.map((c) => c.key).slice(0, 2), ['ghe-cafe/nhua-duc', 'ghe-cafe/inox']);
  assert.equal(chips.reduce((sum, c) => sum + c.count, 0), MODEL_MAP.length, 'every model sits under exactly one chip');
});
