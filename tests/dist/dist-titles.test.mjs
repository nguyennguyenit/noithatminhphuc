// Keyword titles and the ghế xếp landing in the static output.
// Home and the catalog hub share one title (both target "bàn ghế cafe"); their meta descriptions differ.
// A landing with models is indexable and in the sitemap; with none it is noindex, like an empty category.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/lib/catalog/taxonomy.ts';
import { SITE, assertFreshBuild, htmlPages, page, readStatic } from './dist-helpers.mjs';

assertFreshBuild();

const BRAND = 'Nội Thất Minh Phúc';
const TAIL = 'giá rẻ, đẹp cho quán';
const FOLDING = 'san-pham/ghe-xep/index.html';
const FOLDING_URL = `${SITE}/san-pham/ghe-xep/`;

const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const sitemapUrls = () => locs(readStatic('sitemap-index.xml')).flatMap((u) => locs(readStatic(new URL(u).pathname.slice(1))));

const titleOf = (root) => root.querySelector('title').text.replace(/\s+/g, ' ').trim();
const h1Of = (root) => root.querySelector('h1').text.replace(/\s+/g, ' ').trim();
const descOf = (root) => root.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ?? '';

test('home, hub, categories and ghế xếp use the keyword title, the brand once, and a sane length', () => {
  const pages = [
    ['index.html', 'Bàn ghế cafe'],
    ['san-pham/index.html', 'Bàn ghế cafe'],
    ...Object.entries(CATEGORIES).map(([slug, cat]) => [`san-pham/${slug}/index.html`, cat.name]),
    [FOLDING, 'Ghế xếp'],
  ];
  assert.ok(pages.length >= 8, `pages checked: ${pages.length}`);
  for (const [file, name] of pages) {
    const root = page(file);
    const heading = `${name} ${TAIL}`;
    const title = titleOf(root);
    assert.equal(title, `${heading} | ${BRAND}`, file);
    assert.equal(h1Of(root), heading, file);
    assert.equal(title.split(BRAND).length - 1, 1, `${file}: brand once`);
    assert.ok(title.toLocaleLowerCase('vi').includes(name.toLocaleLowerCase('vi')), `${file}: keyword`);
    assert.ok(title.length >= 20 && title.length <= 70, `${file}: title length ${title.length}`);
    assert.doesNotMatch(`${title}\n${h1Of(root)}`, /\b(BQ|BTD|HL|PAK)\b/, file);
    assert.equal(root.querySelector('meta[property="og:title"]')?.getAttribute('content'), title, file);
    assert.ok(descOf(root).length >= 40, `${file}: description`);
  }
  const home = page('index.html');
  const hub = page('san-pham/index.html');
  assert.equal(titleOf(home), titleOf(hub), 'home and hub share the bàn ghế cafe title');
  assert.notEqual(descOf(home), descOf(hub), 'home and hub descriptions differ');
  assert.match(descOf(home), /bàn ghế cafe/i);
  assert.match(descOf(home), /giá từ \d{1,3}(\.\d{3})* đ/);
});

test('every built page has its own meta description, and no title or h1 shows a supplier suffix', () => {
  const pages = htmlPages().filter((f) => f.endsWith('.html'));
  assert.ok(pages.length >= 29, `pages: ${pages.length}`);
  const seen = new Map();
  for (const file of pages) {
    const root = page(file);
    const title = root.querySelector('title')?.text ?? '';
    const h1 = root.querySelector('h1')?.text ?? '';
    assert.doesNotMatch(`${title}\n${h1}`, /\b(BQ|BTD|HL|PAK)\b/, file);
    assert.equal(title.split(BRAND).length - 1, 1, `${file}: brand once`);
    const desc = descOf(root);
    assert.ok(desc.length >= 20, `${file}: description`);
    assert.equal(seen.get(desc), undefined, `${file} repeats the description of ${seen.get(desc)}`);
    seen.set(desc, file);
  }
});

test('ghế xếp price line is the catalog amount in đồng, with no "từ" in front', () => {
  const root = page(FOLDING);
  const card = root.querySelector('[data-product-card] [data-price-from]');
  assert.ok(card, 'price line');
  const raw = card.getAttribute('data-price-from');
  const amount = new Intl.NumberFormat('vi-VN').format(Number(raw));
  assert.equal(card.text.replace(/\s+/g, ' ').trim(), `${amount} đồng`);
  const intro = root.querySelector('h1').nextElementSibling.text.replace(/\s+/g, ' ').trim();
  const shown = `${descOf(root)} ${intro}`;
  assert.match(shown, new RegExp(`giá thấp nhất ${amount.replace(/\./g, '\\.')} đồng`));
  assert.match(shown, /Giá thay đổi theo mẫu lựa chọn/);
  assert.doesNotMatch(shown, /từ\s+\d/iu);
  assert.doesNotMatch(card.text, /từ/iu);
  const product = page('san-pham/ghe-cafe/ghe-camping/index.html');
  const own = product.querySelectorAll('[data-price-from]').find((el) => !el.closest('a'));
  assert.equal(own.text.replace(/\s+/g, ' ').trim(), 'Từ 155.000 đ', 'product page keeps "Từ … đ"');
  const cafeCard = page('san-pham/ghe-cafe/index.html').querySelector('a[href="/san-pham/ghe-cafe/ghe-camping/"] [data-price-from]');
  assert.equal(cafeCard.text.replace(/\s+/g, ' ').trim(), 'Từ 155.000 đ', 'ghế cafe card keeps "Từ … đ"');
});

test('ghế xếp is indexable and in the sitemap when it lists models, noindex and absent when it does not', () => {
  const root = page(FOLDING);
  const count = Number(root.querySelector('[data-product-count]').text.trim());
  assert.ok(Number.isInteger(count) && count >= 0, `count: ${count}`);
  const robots = root.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null;
  const listed = sitemapUrls().includes(FOLDING_URL);
  const hrefs = root.querySelectorAll('#product-grid a').map((a) => a.getAttribute('href'));
  assert.equal(hrefs.length, count, 'one card per model');
  if (count > 0) {
    assert.equal(robots, null, 'models: no robots meta');
    assert.equal(listed, true, 'models: in the sitemap');
    assert.ok(hrefs.every((href) => /^\/san-pham\/ghe-cafe\/[^/]+\/$/.test(href)), hrefs.join(' '));
    assert.ok(hrefs.includes('/san-pham/ghe-cafe/ghe-camping/'), 'camping model is listed');
    assert.ok(page('san-pham/ghe-cafe/index.html').querySelector('a[href="/san-pham/ghe-xep/"]'), 'ghế cafe links the landing');
  } else {
    assert.equal(robots, 'noindex,follow', 'empty landing robots');
    assert.equal(listed, false, 'empty landing not in the sitemap');
  }
});
