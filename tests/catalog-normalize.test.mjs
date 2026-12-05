// Name normalization: supplier tokens, spelling and synonyms collapse to one key per model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeName, stripSupplierTokens, supplierFreeSlug } from '../src/lib/catalog/normalize.ts';
import { productPath } from '../src/lib/catalog/public-urls.ts';

const tsvNames = readFileSync(new URL('./fixtures/pos/pos-variations-2026-12-01.tsv', import.meta.url), 'utf8')
  .trimEnd().split('\n').slice(1).map((line) => line.split('\t')[1]);

test('spike pairs normalize to the same key', () => {
  const cases = {
    'Ghế caming - HL- Màu Sáng': 'ghế camping màu sáng',
    'Ghế Inox lưng thấp (lùn) - Vải': 'ghế inox lưng thấp vải',
    'Ghế Inox lưng thấp  - Vải - BQ': 'ghế inox lưng thấp vải',
    'Ghế ba mảnh đen - HL': 'ghế 3 mảnh đen',
    'Xe quầy café- HL': 'xe quầy cafe',
    'Xe quầy cafe': 'xe quầy cafe',
    'Ghế inox lùn - lưới - HL': 'ghế inox thấp lưới',
    'Ghế inox thấp - lưới - BTD': 'ghế inox thấp lưới',
    'Bàn trà chanh -PAK': 'bàn trà chanh',
    'Ghế caming-PAK': 'ghế camping',
    'Ghế Sport- BQ': 'ghế sport',
    'Ghế Bắn Lưới-Màu Trắng- PAK': 'ghế bắn lưới màu trắng',
    'Ghế 3 mảnh ống vuông-BTD': 'ghế 3 mảnh ống vuông',
    'Ghế lò xo lùn - HL': 'ghế lò xo thấp',
  };
  for (const [raw, expected] of Object.entries(cases)) assert.equal(normalizeName(raw), expected, raw);
});

test('no supplier token, copy prefix or misspelling survives; normalization is idempotent', () => {
  for (const name of tsvNames) {
    const key = normalizeName(name);
    assert.ok(!/\b(bq|btd|hl|pak)\b|sao chép|caming|lùn|café/.test(key), `${name} -> ${key}`);
    assert.equal(normalizeName(key), key, name);
  }
});

test('the 101 spike names give 34 distinct keys', () => {
  assert.equal(new Set(tsvNames.map(normalizeName)).size, 34);
});

test('displayed names and URLs drop supplier suffixes without touching other words', () => {
  const cases = {
    'Ghế Camping - BQ': 'Ghế Camping',
    'Ghế Camping-HL': 'Ghế Camping',
    'Bàn trà chanh -PAK': 'Bàn trà chanh',
    'Ghế inox cao - lưới': 'Ghế inox cao - lưới',
    'Ghế inox - BTD': 'Ghế inox',
    'Size L - BQ': 'Size L',
    'Màu lạ (cam, xanh, trắng, hồng)': 'Màu lạ (cam, xanh, trắng, hồng)',
  };
  for (const [raw, expected] of Object.entries(cases)) {
    assert.equal(stripSupplierTokens(raw), expected, raw);
    assert.equal(stripSupplierTokens(expected), expected, `${raw} idempotent`);
  }
  assert.equal(supplierFreeSlug('ghe-camping-bq'), 'ghe-camping');
  assert.equal(supplierFreeSlug('ghe-hl-camping'), 'ghe-camping');
  assert.equal(supplierFreeSlug('ghe-camping'), 'ghe-camping');
  assert.equal(
    productPath({ category: 'ghe-cafe-btd', slug: 'ghe-camping-hl' }),
    '/san-pham/ghe-cafe/ghe-camping/',
  );
  assert.equal(productPath({ category: 'ghe-cafe', slug: 'ghe-camping' }), '/san-pham/ghe-cafe/ghe-camping/');
});
