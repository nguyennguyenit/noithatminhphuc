// The values the owner confirmed (anh Nguyên, relayed 04/12/2026 13:04): src/data/shop-policy.json is
// the single source of truth for them, and the site shows these sentences verbatim. A different
// hour format ("8h–20h", "8:00 – 20:00") is a second spelling of the same fact and fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import raw from '../src/data/shop-policy.json' with { type: 'json' };
import { CONFIRMED_BY, claimText } from '../src/lib/shop-policy/shop-policy.ts';

const CONFIRMED = {
  warranty: 'Bảo hành 1 năm.',
  warehouseHours: 'Kho mở cửa 8:00–20:00.',
  consultationHours: 'Tư vấn 8:00–21:00.',
};

for (const [id, text] of Object.entries(CONFIRMED)) {
  test(`claimText('${id}') is the confirmed sentence ${JSON.stringify(text)}`, () => {
    assert.equal(claimText(id), text);
    assert.equal(raw.claims[id].confirmedBy, CONFIRMED_BY);
  });
}

test('hour ranges use an en dash (U+2013) with no space around it', () => {
  for (const id of ['warehouseHours', 'consultationHours']) {
    const range = claimText(id).match(/(\d{1,2}:\d{2})(\s*)(\S)(\s*)(\d{1,2}:\d{2})/u);
    assert.ok(range, `${id}: no hour range in ${JSON.stringify(claimText(id))}`);
    assert.equal(range[3].codePointAt(0), 0x2013, `${id}: separator U+${range[3].codePointAt(0).toString(16).toUpperCase()}`);
    assert.equal(range[2] + range[4], '', `${id}: whitespace around the dash`);
  }
});

test('the two hour claims carry the confirmation date 2026-12-04', () => {
  for (const id of ['warehouseHours', 'consultationHours']) assert.equal(raw.claims[id].confirmedAt, '2026-12-04', id);
});
