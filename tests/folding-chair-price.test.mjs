// Ghế xếp price line. Other pages keep "Từ X đ" (formatPriceFrom) and "giá từ X đ".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foldingChairPriceLabel, formatCatalogAmount } from '../src/lib/seo/folding-chair-price.ts';
import { formatPriceFrom } from '../src/lib/utils.ts';

test('the ghế xếp price is the catalog amount plus "đồng", with no "từ"', () => {
  assert.equal(formatCatalogAmount(155000), '155.000');
  const label = foldingChairPriceLabel(155000);
  assert.equal(String(label), '155.000 đồng');
  assert.equal(label.template, '[catalog] đồng');
  assert.doesNotMatch(String(label), /từ/iu);
  assert.equal(formatPriceFrom(155000), 'Từ 155.000 đ');
});
