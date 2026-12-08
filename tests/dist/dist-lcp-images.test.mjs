// Run: pnpm build && pnpm test:dist
// Image loading on the built pages, after the largest paint measured on production
// (plans/reports/261207-cwv-baseline.md): the home hero photo and the main product photo load
// eagerly at high priority behind a preconnect to the POS image host; the catalog and category
// pages paint their h1 first, so none of their images is high priority. Every other image is lazy,
// sized and offered at several POS widths (rules: tests/helpers/lcp-image-report.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STATIC_DIR } from '../helpers/build-output.mjs';
import { lcpImageReport } from '../helpers/lcp-image-report.mjs';

const ROOT = path.join(fileURLToPath(new URL('../..', import.meta.url)), STATIC_DIR);
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const subdirs = (rel) => readdirSync(path.join(ROOT, rel), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.posix.join(rel, d.name));

/** Category pages (san-pham/<category>/) and product pages (san-pham/<category>/<slug>/) that were built. */
function catalogPages() {
  const categories = subdirs('san-pham').filter((dir) => existsSync(path.join(ROOT, dir, 'index.html')));
  const products = categories.flatMap((dir) => subdirs(dir)).filter((dir) => existsSync(path.join(ROOT, dir, 'index.html')));
  return { categories, products };
}

function assertPage(rel, lcp) {
  const { images, problems } = lcpImageReport(read(rel), { lcp });
  assert.ok(images > 0, `${rel}: no <img> at all`);
  assert.deepEqual(problems, [], `${rel}:\n${problems.join('\n')}`);
}

test('home: the hero photo is the only high-priority image, eager, behind a POS preconnect', () => {
  assertPage('index.html', 'main img');
});

test('product pages: the main gallery photo is the only high-priority image, eager, behind a POS preconnect', () => {
  const { products } = catalogPages();
  assert.ok(products.length > 0, 'no built product page under san-pham/<category>/<slug>/');
  for (const dir of products) assertPage(`${dir}/index.html`, 'img[data-gallery-main]');
});

test('catalog and category pages paint their h1 first: every image lazy, none high priority', () => {
  const { categories } = catalogPages();
  assert.ok(categories.length > 0, 'no built category page under san-pham/<category>/');
  assertPage('san-pham/index.html', null);
  for (const dir of categories) {
    const html = read(`${dir}/index.html`);
    // A category still waiting for its first model shows no photo: only the high-priority rule applies.
    if (!/<img\b/.test(html)) {
      assert.deepEqual(lcpImageReport(html, { lcp: null }).problems, [], dir);
      continue;
    }
    assertPage(`${dir}/index.html`, null);
  }
});
