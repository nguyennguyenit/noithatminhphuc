// Ghế xếp price line. Other pages keep "Từ X đ" (formatPriceFrom) and "giá từ X đ".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foldingChairPriceLabel, foldingChairPriceSummary, formatCatalogAmount } from '../src/lib/seo/folding-chair-price.ts';
import { formatPriceFrom } from '../src/lib/utils.ts';

test('the ghế xếp card price is the catalog amount plus "đồng", with no "từ"', () => {
  assert.equal(formatCatalogAmount(155000), '155.000');
  const label = foldingChairPriceLabel(155000);
  assert.equal(String(label), '155.000 đồng');
  assert.equal(label.template, '[catalog] đồng');
  assert.doesNotMatch(String(label), /từ/iu);
  assert.equal(formatPriceFrom(155000), 'Từ 155.000 đ');
});

test('the ghế xếp summary names the lowest price and says it changes with the option', () => {
  const summary = foldingChairPriceSummary(1, 155000);
  assert.equal(String(summary), '1 mẫu, giá thấp nhất 155.000 đồng. Giá thay đổi theo mẫu lựa chọn');
  assert.equal(summary.template, '[catalog] mẫu, giá thấp nhất [catalog] đồng. Giá thay đổi theo mẫu lựa chọn');
  assert.doesNotMatch(String(summary), /từ/iu);
  assert.equal(String(foldingChairPriceSummary(1, 175000)), '1 mẫu, giá thấp nhất 175.000 đồng. Giá thay đổi theo mẫu lựa chọn');
  assert.equal(foldingChairPriceSummary(0, null), 'đang cập nhật mẫu');
});
