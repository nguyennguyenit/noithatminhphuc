// Run: pnpm test
// Studio product photos (src/lib/catalog/studio-images.ts): every listed model is a real public
// model, every photo exists at every width and nothing else sits in public/images/products, and a
// model with studio photos shows them instead of its POS photos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { parseSnapshot } from '../src/lib/catalog/snapshot.ts';
import { posImageSrcset } from '../src/lib/catalog/pos-image.ts';
import {
  STUDIO_IMAGE_COUNTS,
  STUDIO_IMAGE_WIDTHS,
  productImageSrcset,
  studioImageSrcset,
  studioImagesFor,
  withStudioImages,
} from '../src/lib/catalog/studio-images.ts';

const DIR = 'public/images/products';
const POS = 'https://content.pancake.vn/2-25/2025/3/11/a.jpg';

/** File names a studio photo path stands for, one per width. */
const filesOf = (src) => STUDIO_IMAGE_WIDTHS.map((w, i, all) => src.split('/').pop().replace(/\.webp$/, i === all.length - 1 ? '.webp' : `-${w}.webp`));

test('every model with studio photos is a public model of the committed catalog', () => {
  const { models } = groupCatalog(parseSnapshot(readFileSync('src/data/catalog-snapshot.json', 'utf8')).variations);
  const slugs = new Set(models.map((m) => m.slug));
  const unknown = Object.keys(STUDIO_IMAGE_COUNTS).filter((slug) => !slugs.has(slug));
  assert.deepEqual(unknown, []);
});

test('every studio photo exists at every width, and the folder holds nothing else', () => {
  const expected = Object.keys(STUDIO_IMAGE_COUNTS).flatMap((slug) => studioImagesFor(slug).flatMap(filesOf));
  assert.deepEqual(expected.filter((name) => !existsSync(`${DIR}/${name}`)), []);
  assert.deepEqual(readdirSync(DIR).filter((name) => !expected.includes(name)), []);
});

test('a model with studio photos shows them in place of its POS photos; others keep POS', () => {
  const base = { title: 'x', category: 'ghe-cafe', subgroup: 'x', priceFrom: 1, options: [], variationIds: ['v'], images: [POS] };
  assert.deepEqual(withStudioImages({ ...base, slug: 'ghe-kim-cuong' }).images, [
    '/images/products/ghe-kim-cuong-1.webp',
    '/images/products/ghe-kim-cuong-2.webp',
    '/images/products/ghe-kim-cuong-3.webp',
  ]);
  assert.deepEqual(withStudioImages({ ...base, slug: 'mau-chua-co-anh-studio' }).images, [POS]);
  assert.deepEqual(studioImagesFor('constructor'), []);
});

test('srcset: studio widths for a studio photo, resized POS URLs for a POS photo, none otherwise', () => {
  assert.equal(
    studioImageSrcset('/images/products/ban-la-2.webp'),
    '/images/products/ban-la-2-480.webp 480w, /images/products/ban-la-2-800.webp 800w, /images/products/ban-la-2.webp 1200w',
  );
  assert.equal(productImageSrcset('/images/products/ban-la-2.webp'), studioImageSrcset('/images/products/ban-la-2.webp'));
  assert.equal(productImageSrcset(POS), posImageSrcset(POS));
  for (const url of [undefined, '', '/images/logo.png', '/images/products/ban-la-2-480.webp', 'https://evil.example/images/products/ban-la-2.webp']) {
    assert.equal(studioImageSrcset(url), undefined, String(url));
  }
});
