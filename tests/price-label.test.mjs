// Run: pnpm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPriceFrom, PRICE_PLACEHOLDER } from '../src/lib/utils.ts';

test('formatPriceFrom shows "Từ <giá> đ" with Vietnamese thousands separators', () => {
  assert.equal(formatPriceFrom(120000), 'Từ 120.000 đ');
  assert.equal(formatPriceFrom(1500000), 'Từ 1.500.000 đ');
});

test('formatPriceFrom falls back to the placeholder when there is no usable price', () => {
  for (const price of [undefined, null, 0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(formatPriceFrom(price), PRICE_PLACEHOLDER, String(price));
  }
});
