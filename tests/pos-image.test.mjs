// Run: pnpm test
// Responsive POS photo URLs (src/lib/catalog/pos-image.ts): the resize segment goes right after the
// first path segment, the box height is twice the width, and anything that is not a plain POS
// photo URL gets no srcset (it keeps its src alone).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POS_IMAGE_ORIGIN, POS_IMAGE_WIDTHS, posImageAtWidth, posImageSrcset } from '../src/lib/catalog/pos-image.ts';

const PHOTO = 'https://content.pancake.vn/2-25/2025/3/11/f01eceee61ddf5ba5fd67964f4d44ac9cecb0b9c.jpg';

test('the POS image origin is the CDN host, for preconnect', () => {
  assert.equal(POS_IMAGE_ORIGIN, 'https://content.pancake.vn');
});

test('posImageAtWidth inserts s<W>x<2W> after the first path segment', () => {
  assert.equal(
    posImageAtWidth(PHOTO, 480),
    'https://content.pancake.vn/2-25/s480x960/2025/3/11/f01eceee61ddf5ba5fd67964f4d44ac9cecb0b9c.jpg',
  );
  assert.equal(
    posImageAtWidth('https://content.pancake.vn/2-2607/2026/7/14/e9e1482de253524821a0bff150956ae4c4efada2.png', 320),
    'https://content.pancake.vn/2-2607/s320x640/2026/7/14/e9e1482de253524821a0bff150956ae4c4efada2.png',
  );
});

test('posImageAtWidth rejects a width that is not a positive integer', () => {
  for (const width of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => posImageAtWidth(PHOTO, width), RangeError, String(width));
  }
});

test('posImageSrcset lists every default width with a matching w descriptor', () => {
  const srcset = posImageSrcset(PHOTO);
  const candidates = srcset.split(', ').map((c) => c.split(' '));
  assert.deepEqual(candidates.map(([, d]) => d), POS_IMAGE_WIDTHS.map((w) => `${w}w`));
  for (const [url, descriptor] of candidates) {
    const w = Number.parseInt(descriptor, 10);
    assert.equal(url, posImageAtWidth(PHOTO, w));
  }
});

test('posImageSrcset leaves non-POS or oddly shaped URLs without a srcset', () => {
  for (const url of [
    undefined,
    '',
    '/images/logo.png',
    'https://example.com/2-25/2025/a.jpg',
    'http://content.pancake.vn/2-25/2025/a.jpg',
    'https://content.pancake.vn/a.jpg',
    'https://content.pancake.vn/2-25/',
    'https://content.pancake.vn//2025/a.jpg',
    'https://content.pancake.vn/2-25/2025/a.jpg?w=1',
    'https://content.pancake.vn/2-25/2025/a.jpg#x',
  ]) {
    assert.equal(posImageSrcset(url), undefined, String(url));
  }
  assert.equal(posImageSrcset(PHOTO, []), undefined);
});
