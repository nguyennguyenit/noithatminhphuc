// Run: pnpm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEATURED_PRODUCTS } from '../src/lib/queries.ts';
import { productDetailHref } from '../src/lib/utils.ts';

test('FEATURED_PRODUCTS only selects products that have a slug and a category slug', () => {
  const filter = FEATURED_PRODUCTS.slice(FEATURED_PRODUCTS.indexOf('*['), FEATURED_PRODUCTS.indexOf(']'));
  assert.match(filter, /defined\(slug\.current\)/);
  assert.match(filter, /defined\(category->slug\.current\)/);
});

test('productDetailHref builds /san-pham/<category>/<slug>', () => {
  assert.equal(productDetailHref({ slug: { current: 'ban-ghe-cnc' }, categorySlug: 'ban-ghe-ngoai-troi' }), '/san-pham/ban-ghe-ngoai-troi/ban-ghe-cnc');
});

test('productDetailHref returns null (item skipped) instead of throwing when slug or category is missing', () => {
  for (const product of [
    { slug: null, categorySlug: 'ban-ghe-ngoai-troi' },
    { slug: undefined, categorySlug: 'ban-ghe-ngoai-troi' },
    { slug: {}, categorySlug: 'ban-ghe-ngoai-troi' },
    { slug: { current: '' }, categorySlug: 'ban-ghe-ngoai-troi' },
    { slug: { current: 'ban-ghe-cnc' }, categorySlug: null },
    { slug: { current: 'ban-ghe-cnc' } },
  ]) {
    assert.equal(productDetailHref(product), null, JSON.stringify(product));
  }
});
