// Built output vs src/data/catalog-image-blocklist.json: no blocked POS image (matched by its image
// id, in any date folder) appears in any built file but /catalog-public.json, the POS mirror the
// weekly snapshot job re-checks (src/lib/catalog/image-blocklist.ts). Each product page shows
// exactly its model's own unblocked images (gallery, Product JSON-LD, og:image); a model left with
// none shows the placeholder, the site logo as og:image and no JSON-LD image.
// Expected images are derived from the built /catalog-public.json, the catalog this build used.
// Needs `pnpm build` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { OUTPUT_DIR, STATIC_DIR } from '../helpers/build-output.mjs';
import { groupCatalog } from '../../src/lib/catalog/group.ts';
import { BLOCKED_IMAGE_IDS, withoutBlockedImages } from '../../src/lib/catalog/image-blocklist.ts';
import { productPath } from '../../src/lib/catalog/public-urls.ts';
import { parseSnapshot } from '../../src/lib/catalog/snapshot.ts';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const OUT = path.join(REPO, OUTPUT_DIR);
const STATIC = path.join(REPO, STATIC_DIR);
const POS_MIRROR = 'catalog-public.json';
const TEXT_FILE = /\.(?:html|xml|txt|json|js|mjs|css|webmanifest|svg)$/u;

/** Every text file under the build output, as [path relative to it (posix), text]. */
function builtTextFiles() {
  return readdirSync(OUT, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && TEXT_FILE.test(d.name))
    .map((d) => {
      const abs = path.join(d.parentPath, d.name);
      return [path.relative(OUT, abs).split(path.sep).join('/'), readFileSync(abs, 'utf8')];
    });
}

/** The models of this build, from its /catalog-public.json, with the images their pages must show. */
function builtModels() {
  const file = path.join(STATIC, POS_MIRROR);
  assert.ok(existsSync(file), `${POS_MIRROR} is missing: run pnpm build first`);
  const { models } = groupCatalog(parseSnapshot(readFileSync(file, 'utf8')).variations);
  assert.ok(models.length > 20, `positive control: ${models.length} models in ${POS_MIRROR}`);
  return withoutBlockedImages(models);
}

function productPage(model) {
  const file = path.join(STATIC, productPath(model), 'index.html');
  assert.ok(existsSync(file), `${productPath(model)} was not built`);
  return parse(readFileSync(file, 'utf8'));
}

test('no built file but the POS mirror holds a blocked image', () => {
  const files = builtTextFiles();
  const pages = files.filter(([rel]) => /^san-pham\/[^/]+\/[^/]+\/index\.html$/u.test(rel));
  assert.ok(pages.length > 20, `positive control: ${pages.length} product pages built`);
  assert.ok(files.some(([rel]) => rel === POS_MIRROR), `${POS_MIRROR} was not built`);
  const leaks = files
    .filter(([rel]) => rel !== POS_MIRROR)
    .flatMap(([rel, text]) => [...BLOCKED_IMAGE_IDS].filter((id) => text.toLowerCase().includes(id)).map((id) => `${rel}: ${id}`));
  assert.deepEqual(leaks, []);
});

test('each product page shows its own unblocked images, or the placeholder when none is left', () => {
  const models = builtModels();
  assert.ok(models.some((m) => m.images.length === 0), 'positive control: a model with every image blocked');
  for (const model of models) {
    const page = productPage(model);
    const where = productPath(model);
    const main = page.querySelector('[data-gallery-main]');
    const empty = page.querySelector('[data-gallery-empty]');
    const thumbs = page.querySelectorAll('[data-gallery-thumb]').map((b) => b.getAttribute('data-gallery-thumb'));
    const og = page.querySelector('meta[property="og:image"]')?.getAttribute('content') ?? '';
    const product = page.querySelectorAll('script[type="application/ld+json"]').map((s) => JSON.parse(s.textContent)).find((d) => d['@type'] === 'Product');
    assert.ok(product, `${where}: no Product JSON-LD`);

    if (model.images.length === 0) {
      assert.equal(main, null, `${where}: main image`);
      assert.ok(empty, `${where}: no placeholder`);
      assert.deepEqual(thumbs, [], `${where}: thumbnails`);
      assert.match(og, /\/images\/logo\.png$/u, `${where}: og:image`);
      assert.equal('image' in product, false, `${where}: Product JSON-LD image`);
    } else {
      assert.equal(empty, null, `${where}: placeholder next to images`);
      assert.equal(main?.getAttribute('src'), model.images[0], `${where}: main image`);
      assert.deepEqual(thumbs, model.images.length > 1 ? model.images : [], `${where}: thumbnails`);
      assert.equal(og, model.images[0], `${where}: og:image`);
      assert.deepEqual(product.image, model.images, `${where}: Product JSON-LD image`);
    }
  }
});
