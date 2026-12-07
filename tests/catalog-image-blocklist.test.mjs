// Images blocked from the site (src/data/catalog-image-blocklist.json): the data is checked, a
// blocked image is removed from every public model by its POS image id, a model keeps its own
// remaining images in order, and a model left with none gets an empty list (the page shows the
// placeholder), never another model's image. The built output: tests/dist/dist-image-blocklist.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCatalog } from '../src/lib/catalog/build-catalog.ts';
import { BLOCKED_IMAGE_IDS, isBlockedImage, parseImageBlocklist, posImageId, withoutBlockedImages } from '../src/lib/catalog/image-blocklist.ts';

const ID_A = 'f01eceee61ddf5ba5fd67964f4d44ac9cecb0b9c';
const ID_B = 'aea1ed2b23b81cee1e6e84cba99e95e309f6b895';
const ID_OK = '6d9de21c392e998f4b3dbe372ea9bbdc7e64c3c5';
const pos = (id, folder = '2-25/2025/3/11', ext = 'jpg') => `https://content.pancake.vn/${folder}/${id}.${ext}`;
const entry = (over = {}) => ({ imageId: ID_A, url: pos(ID_A), reason: 'Logo và hotline của đơn vị khác.', ...over });

const model = (slug, images, options = []) => ({ slug, title: slug, category: 'ghe-cafe', subgroup: 'x', priceFrom: 100000, options, images, variationIds: [slug] });

test('posImageId is the last path segment without extension, lower case, and only a 40-hex id', () => {
  assert.equal(posImageId(pos(ID_A)), ID_A);
  assert.equal(posImageId(pos(ID_A.toUpperCase(), '2-2511/2025/11/25', 'PNG')), ID_A);
  assert.equal(posImageId(`${pos(ID_A)}?w=200#x`), ID_A);
  for (const bad of ['', 'not a url', 'https://content.pancake.vn/2-25/2025/3/11/', 'https://content.pancake.vn/a.jpg', `https://content.pancake.vn/${ID_A}0.jpg`]) {
    assert.equal(posImageId(bad), null, bad);
  }
});

test('the parser accepts a well-formed list and rejects each malformed entry, naming the field', () => {
  assert.deepEqual(parseImageBlocklist({ images: [entry()] }).images, [entry()]);
  assert.deepEqual(parseImageBlocklist({ images: [] }).images, []);
  const cases = [
    [{ images: [entry({ imageId: 'F01ECEEE61DDF5BA5FD67964F4D44AC9CECB0B9C' })] }, /images\.0\.imageId/],
    [{ images: [entry({ imageId: 'abc' })] }, /images\.0\.imageId/],
    [{ images: [entry({ url: `https://example.com/${ID_A}.jpg` })] }, /images\.0\.url/],
    [{ images: [entry({ url: pos(ID_B) })] }, /images\.0\.url: does not end in the image id/],
    [{ images: [entry({ reason: '' })] }, /images\.0\.reason/],
    [{ images: [entry({ reason: ' có khoảng trắng ' })] }, /images\.0\.reason/],
    [{ images: [entry({ models: ['ghe-ban-nem'] })] }, /images\.0/],
    [{ images: [entry(), entry({ url: pos(ID_A, '2-25/2025/4/18') })] }, /images\.1\.imageId: .* listed twice/],
    [{ images: [entry()], extra: true }, /\(root\)/],
    [{}, /images/],
    [null, /\(root\)/],
  ];
  for (const [input, message] of cases) assert.throws(() => parseImageBlocklist(input), message, JSON.stringify(input));
});

test('the committed list is valid and holds the third-party images that were checked by eye', () => {
  const raw = JSON.parse(readFileSync(new URL('../src/data/catalog-image-blocklist.json', import.meta.url), 'utf8'));
  const list = parseImageBlocklist(raw);
  assert.equal(BLOCKED_IMAGE_IDS.size, list.images.length);
  // Hoaphathcm, Bảo Phát, Lương Sơn, Lan Anh INC, 5giay.vn, QUI PHÚC, Inox Đại Nghĩa.
  for (const id of [ID_A, ID_B, '09b5e7c5022930885e2a1c364a7790fec415c7dc', 'c6fe4b503e882a8d6ce6e9c6a74ba1d3fa55cff0', 'e1c1ef66c9d404c3abd14e6ff97de6069096455b', '59f8edcc08f280409276575cafd1ebe82661a2fd', '54a4b2b49107c4f9f00d1ea0c8c8eb70a0377c43']) {
    assert.ok(BLOCKED_IMAGE_IDS.has(id), id);
  }
  // The shop's own photos (its hotline 0799 169 486 and price labels) are not blocked.
  for (const id of [ID_OK, 'e9e1482de253524821a0bff150956ae4c4efada2', '14396e30b8264e2a8f4a1d93f57233a8277f718a', '1ddc3451803c40395a5e93353d6103bf0fab6e5d']) {
    assert.ok(!BLOCKED_IMAGE_IDS.has(id), id);
  }
});

test('isBlockedImage matches the image id in any date folder and extension, nothing else', () => {
  const blocked = new Set([ID_A]);
  assert.ok(isBlockedImage(pos(ID_A), blocked));
  assert.ok(isBlockedImage(pos(ID_A, '2-2607/2026/7/14', 'png'), blocked));
  assert.ok(!isBlockedImage(pos(ID_OK), blocked));
  assert.ok(!isBlockedImage(`https://content.pancake.vn/x/${ID_A}-copy.jpg`, blocked));
  assert.ok(!isBlockedImage('not a url', blocked));
});

test('a partly blocked model keeps its own other images in order; a fully blocked one gets none; others are unchanged', () => {
  const blocked = new Set([ID_A, ID_B]);
  const ok1 = pos(ID_OK);
  const ok2 = pos('a4739fc50acd80e9ec348ebb69bb786322b34df7', '2-25/2025/3/24', 'png');
  const models = [
    model('partly', [pos(ID_A), ok1, pos(ID_B, '2-25/2025/4/18'), ok2], [
      { label: 'Đen', priceFrom: 100000, images: [pos(ID_A), ok1] },
      { label: 'Trắng', priceFrom: 110000, images: [ok2] },
    ]),
    model('fully', [pos(ID_A), pos(ID_B)]),
    model('clean', [ok2, ok1]),
  ];
  const before = structuredClone(models);
  const [partly, fully, clean] = withoutBlockedImages(models, blocked);
  assert.deepEqual(partly.images, [ok1, ok2]);
  assert.deepEqual(partly.options.map((o) => o.images), [[ok1], [ok2]]);
  assert.deepEqual(fully.images, []);
  assert.deepEqual(clean, before[2]);
  assert.deepEqual({ ...partly, images: before[0].images, options: before[0].options }, before[0], 'only images change');
  assert.deepEqual(models, before, 'the input is not mutated');
});

test('the built catalog (committed snapshot) shows no blocked image, keeps each model to its own images, and leaves the POS mirror whole', async () => {
  const built = await buildCatalog({ CATALOG_SOURCE: 'snapshot' });
  const all = built.models.flatMap((m) => [...m.images, ...m.options.flatMap((o) => o.images)]);
  assert.ok(all.length > 20, `positive control: ${all.length} images`);
  assert.deepEqual(all.filter((url) => isBlockedImage(url)), []);
  assert.deepEqual(Object.values(built.byCategory).flat().flatMap((m) => m.images).filter((url) => isBlockedImage(url)), []);

  const bySlug = Object.fromEntries(built.models.map((m) => [m.slug, m]));
  // Only image was a third-party one: the page shows the placeholder.
  for (const slug of ['ghe-1-manh', 'ghe-ban-nem', 'ghe-inox-lung-thap-vai', 'ban-cnc', 'luoi-ghe-lo-xo-cao']) assert.deepEqual(bySlug[slug].images, [], slug);
  // Partly blocked: the model's own remaining images only.
  const snapshot = JSON.parse(readFileSync(new URL('../src/data/catalog-snapshot.json', import.meta.url), 'utf8'));
  for (const slug of ['ghe-camping', 'ghe-ban-luoi', 'ghe-inox-thap-luoi']) {
    const own = new Set(snapshot.variations.filter((v) => bySlug[slug].variationIds.includes(v.id)).flatMap((v) => v.images));
    assert.ok(bySlug[slug].images.length > 0, slug);
    assert.ok(bySlug[slug].images.every((url) => own.has(url)), `${slug} shows only its own images`);
  }
  // /catalog-public.json is the POS mirror the weekly snapshot job re-checks: it keeps every image.
  assert.ok([...BLOCKED_IMAGE_IDS].every((id) => built.publicCatalogText.includes(id)));
});
