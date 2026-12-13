// Structured data, canonical URLs, sitemap and robots.txt in the static output.
// Acceptance: reports/fable-acceptance-dot2.md B13, B14, B16, B17 (plan Q6, Q11, Astra 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parsePost } from '../helpers/blog-fixtures.mjs';
import { parse } from 'node-html-parser';
import { blogPostSchema } from '../../src/lib/blog/schema.ts';
import { CATEGORIES } from '../../src/lib/catalog/taxonomy.ts';
import { studioImagesFor } from '../../src/lib/catalog/studio-images.ts';
import { REPO, SITE, assertFreshBuild, builtPages, existsInOutput, htmlPages, jsonLdBlocks, jsonLdNodes, page, pathOfFile, readStatic, staticFiles } from './dist-helpers.mjs';

assertFreshBuild();

const PRICES = {
  'ghe-cafe/ghe-cnc': 130000, 'ghe-cafe/ghe-cnc-lo-oval': 145000, 'ghe-cafe/ghe-la': 115000, 'ghe-cafe/ghe-kim-cuong': 135000,
  'ghe-cafe/ghe-1-manh': 150000, 'ghe-cafe/ghe-3-manh': 155000, 'ghe-cafe/ghe-3-manh-ong-vuong': 150000, 'ghe-cafe/ghe-sport': 185000,
  'ghe-cafe/ghe-inox-cao-luoi': 108000, 'ghe-cafe/ghe-inox-cao-vai': 105000, 'ghe-cafe/ghe-inox-thap-luoi': 100000,
  'ghe-cafe/ghe-inox-lung-thap-vai': 95000, 'ghe-cafe/ghe-lo-xo-cao': 115000, 'ghe-cafe/ghe-lo-xo-cao-co-tay-tua': 160000,
  'ghe-cafe/ghe-lo-xo-thap': 105000, 'ghe-cafe/ghe-ban-luoi': 140000, 'ghe-cafe/ghe-ban-luoi-vuong-chu-thap': 155000,
  'ghe-cafe/ghe-ban-nem': 150000, 'ghe-cafe/ghe-camping': 155000, 'ghe-cafe/ghe-sat-vai-bo': 105000, 'ghe-cafe/ghe-bar-90cm': 240000,
  'ban-cafe/ban-tra-chanh': 88000, 'ban-cafe/ban-cnc': 115000, 'ban-cafe/ban-cnc-canh-vuong': 145000, 'ban-cafe/ban-la': 115000,
  'ban-cafe/ban-gia-day': 135000, 'ban-cafe/ban-da-giac': 155000, 'xe-quay-cafe/xe-quay-cafe': 2972000, 'phu-kien/luoi-ghe-lo-xo-cao': 55000,
};
const CATEGORY_NAMES = { 'ghe-cafe': 'Ghế cafe', 'ban-cafe': 'Bàn cafe', 'xe-quay-cafe': 'Xe quầy cafe', 'phu-kien': 'Phụ kiện' };
// Breadcrumb parent of each category: the cafe hub.
const CATEGORY_PARENT = { 'ghe-cafe': 'Bàn ghế cafe', 'ban-cafe': 'Bàn ghế cafe', 'xe-quay-cafe': 'Bàn ghế cafe', 'phu-kien': 'Bàn ghế cafe' };
/** Where the shop sells, written by hand: on the Organization and the workshop FurnitureStores only. */
const VIETNAM = { '@type': 'Country', name: 'Việt Nam' };
// FurnitureStore and PostalAddress are forbidden except in the two workshop blocks (WORKSHOP_LD),
// which must equal these nodes exactly; every other block is checked against the whole list.
const FORBIDDEN_LD = /AggregateOffer|"availability"|"brand"|aggregateRating|"review"|"sku"|"mpn"|"gtin|FurnitureStore|LocalBusiness|PostalAddress|openingHours/;
// The workshops as the shop gave them (src/config/site.ts), written by hand: no geo, hours, postal code;
// areaServed is the Country Việt Nam (the shop delivers nationwide).
const workshopLd = (name, streetAddress, addressLocality, addressRegion, hasMap) => ({
  '@context': 'https://schema.org',
  '@type': 'FurnitureStore',
  name: `Nội Thất Minh Phúc - ${name}`,
  address: { '@type': 'PostalAddress', streetAddress, addressLocality, addressRegion, addressCountry: 'VN' },
  telephone: '+84799169486',
  url: `${SITE}/lien-he/`,
  hasMap,
  areaServed: VIETNAM,
});
const WORKSHOP_LD = [
  workshopLd('Xưởng Hồ Chí Minh', 'Đường 1A, Vĩnh Lộc B', 'Bình Chánh', 'Hồ Chí Minh', 'https://maps.app.goo.gl/YMZACVKR5y1SdcBb8'),
  workshopLd('Xưởng Hà Nội', 'Đường liên thôn, Phượng Dực', 'Phú Xuyên', 'Hà Nội', 'https://maps.app.goo.gl/B9JwCa4grUPTy7Wz5'),
];
/** Pages that carry the workshop blocks: the home page and the contact page that lists the workshops. */
const WORKSHOP_ROUTES = ['/', '/lien-he'];
const productFiles = Object.keys(PRICES).map((k) => `san-pham/${k}/index.html`);
const nodesOf = (root) => jsonLdBlocks(root).flatMap(jsonLdNodes);
const ofType = (root, type) => nodesOf(root).filter((n) => n['@type'] === type);
const toOutputPath = (url) => {
  const u = new URL(url);
  assert.equal(u.origin, SITE, url);
  return u.pathname;
};

test('every JSON-LD block parses and declares the schema.org context; none uses forbidden types or fields, except the two exact workshop blocks', async () => {
  let blocks = 0;
  for (const [route, html] of await builtPages()) {
    for (const b of jsonLdBlocks(parse(html))) {
      blocks++;
      assert.equal(b['@context'], 'https://schema.org', route);
      if (b['@type'] === 'FurnitureStore') {
        assert.ok(WORKSHOP_ROUTES.includes(route), `${route}: workshop block outside ${WORKSHOP_ROUTES.join(', ')}`);
        assert.ok(WORKSHOP_LD.some((w) => JSON.stringify(w) === JSON.stringify(b)), `${route}: workshop block differs: ${JSON.stringify(b)}`);
      } else {
        assert.doesNotMatch(JSON.stringify(b), FORBIDDEN_LD, route);
      }
    }
  }
  assert.ok(blocks >= 29 * 2 + 1 + 2 * WORKSHOP_ROUTES.length, `blocks: ${blocks}`);
});

test('the home page and /lien-he/ carry exactly the two workshop FurnitureStore blocks; hasMap is each workshop\'s own link', async () => {
  const pages = await builtPages();
  for (const route of WORKSHOP_ROUTES) {
    const stores = jsonLdBlocks(parse(pages.get(route) ?? '')).filter((b) => b['@type'] === 'FurnitureStore');
    assert.deepEqual(stores, WORKSHOP_LD, route);
    assert.deepEqual(stores.map((s) => s.hasMap), ['https://maps.app.goo.gl/YMZACVKR5y1SdcBb8', 'https://maps.app.goo.gl/B9JwCa4grUPTy7Wz5'], route);
    for (const s of stores) assert.deepEqual(Object.keys(s.address).sort(), ['@type', 'addressCountry', 'addressLocality', 'addressRegion', 'streetAddress'], route);
  }
  for (const [route, html] of pages) {
    const nodes = jsonLdBlocks(parse(html)).flatMap(jsonLdNodes);
    if (!WORKSHOP_ROUTES.includes(route)) assert.deepEqual(nodes.filter((n) => n['@type'] === 'FurnitureStore' || n['@type'] === 'PostalAddress'), [], route);
    assert.deepEqual(nodes.filter((n) => n['@type'] === 'LocalBusiness' || 'geo' in n || 'openingHours' in n || 'openingHoursSpecification' in n || 'postalCode' in n), [], route);
  }
});

test('each product page has exactly one Product with one Offer at the displayed "từ" price; other pages none', () => {
  for (const f of htmlPages()) {
    const products = ofType(page(f), 'Product');
    assert.equal(products.length, productFiles.includes(f) ? 1 : 0, f);
  }
  for (const [key, price] of Object.entries(PRICES)) {
    const f = `san-pham/${key}/index.html`;
    const root = page(f);
    const [p] = ofType(root, 'Product');
    const url = `${SITE}/san-pham/${key}/`;
    assert.deepEqual(Object.keys(p).sort(), ['@context', '@type', 'description', 'image', 'name', 'offers', 'url'], f);
    assert.deepEqual(Object.keys(p.offers).sort(), ['@type', 'itemCondition', 'price', 'priceCurrency', 'url'], f);
    assert.equal(p.offers['@type'], 'Offer');
    assert.ok(Number.isInteger(p.offers.price), `${f}: price is a number`);
    assert.equal(p.offers.price, price, f);
    const shown = root.querySelectorAll('[data-price-from]').find((el) => !el.closest('a'));
    assert.equal(String(p.offers.price), shown.getAttribute('data-price-from'), f);
    assert.equal(p.offers.priceCurrency, 'VND');
    assert.equal(p.offers.itemCondition, 'https://schema.org/NewCondition');
    assert.equal(p.url, url);
    assert.equal(p.offers.url, url);
    assert.equal(root.querySelector('link[rel="canonical"]').getAttribute('href'), url);
    // Studio photos (src/lib/catalog/studio-images.ts) as absolute www URLs when the model has them, else POS photos.
    const studio = studioImagesFor(key.split('/').pop()).map((src) => `${SITE}${src}`);
    assert.ok(Array.isArray(p.image) && p.image.length >= 1, f);
    if (studio.length) assert.deepEqual(p.image, studio, f);
    else assert.ok(p.image.every((i) => i.startsWith('https://content.pancake.vn/')), f);
    const money = p.description.match(/\d{1,3}(\.\d{3})+/g) ?? [];
    for (const m of money) assert.equal(Number(m.replace(/\./g, '')), price, `${f}: description amount ${m}`);
  }
});

test('product breadcrumbs: Trang chủ > category parent > category > model, positions 1..4, URLs on the site', () => {
  for (const f of htmlPages()) {
    for (const b of ofType(page(f), 'BreadcrumbList')) {
      assert.deepEqual(b.itemListElement.map((i) => i.position), b.itemListElement.map((_, i) => i + 1), f);
      for (const i of b.itemListElement) assert.ok(existsInOutput(toOutputPath(i.item)), `${f}: ${i.item}`);
    }
  }
  for (const key of Object.keys(PRICES)) {
    const root = page(`san-pham/${key}/index.html`);
    const lists = ofType(root, 'BreadcrumbList');
    assert.equal(lists.length, 1, key);
    const [cat] = key.split('/');
    const h1 = root.querySelector('h1').text.trim();
    assert.deepEqual(lists[0].itemListElement.map((i) => i.name), ['Trang chủ', CATEGORY_PARENT[cat], CATEGORY_NAMES[cat], h1], key);
    const visible = root.querySelectorAll('nav[aria-label="Breadcrumb"] li').map((li) => li.text.replace(/\s+/g, ' ').trim());
    assert.deepEqual(visible, ['Trang chủ', CATEGORY_PARENT[cat], CATEGORY_NAMES[cat], h1], `${key}: visible breadcrumb`);
  }
});

test('category breadcrumbs: every category under "Bàn ghế cafe"; visible and JSON-LD agree', () => {
  assert.deepEqual(Object.keys(CATEGORIES).sort(), Object.keys(CATEGORY_NAMES).sort());
  for (const [cat, name] of Object.entries(CATEGORY_NAMES)) {
    const root = page(`san-pham/${cat}/index.html`);
    const lists = ofType(root, 'BreadcrumbList');
    assert.equal(lists.length, 1, cat);
    const want = ['Trang chủ', CATEGORY_PARENT[cat], name];
    assert.deepEqual(lists[0].itemListElement.map((i) => i.name), want, cat);
    assert.deepEqual(lists[0].itemListElement.map((i) => i.item), [`${SITE}/`, `${SITE}/san-pham/`, `${SITE}/san-pham/${cat}/`], cat);
    const visible = root.querySelectorAll('nav[aria-label="Breadcrumb"] li').map((li) => li.text.replace(/\s+/g, ' ').trim());
    assert.deepEqual(visible, want, `${cat}: visible breadcrumb`);
    assert.equal(root.querySelector('nav[aria-label="Breadcrumb"] a[href="/san-pham/"]')?.text.trim(), CATEGORY_PARENT[cat], `${cat}: parent links the hub page`);
  }
});

test('one Organization block, on the home page only, with name, url, logo, telephone and areaServed; elsewhere only as a blog post author and publisher', () => {
  for (const f of htmlPages()) {
    const blocks = jsonLdBlocks(page(f));
    const home = f === 'index.html' ? 1 : 0;
    assert.equal(blocks.filter((b) => b['@type'] === 'Organization').length, home, f);
    const posts = blocks.filter((b) => b['@type'] === 'BlogPosting').length;
    assert.equal(ofType(page(f), 'Organization').length, home + 2 * posts, f);
  }
  const [org] = ofType(page('index.html'), 'Organization');
  assert.deepEqual(org, {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Nội Thất Minh Phúc',
    url: `${SITE}/`,
    logo: `${SITE}/images/logo-minh-phuc.png`,
    telephone: '+84799169486',
    areaServed: VIETNAM,
  });
  // Opening hours stay as visible page text only, never in the home page JSON-LD.
  assert.doesNotMatch(JSON.stringify(jsonLdBlocks(page('index.html'))), /openingHours/);
});

test('areaServed is Việt Nam on every Organization (home, blog author and publisher) and workshop FurnitureStore, and nowhere else', async () => {
  const { '@context': _, ...org } = ofType(page('index.html'), 'Organization')[0];
  let carriers = 0;
  // Every built page, the on-demand /lien-he included.
  for (const [route, html] of await builtPages()) {
    for (const b of jsonLdBlocks(parse(html))) {
      if (['Product', 'ItemList', 'BreadcrumbList'].includes(b['@type'])) assert.doesNotMatch(JSON.stringify(b), /areaServed/, `${route}: ${b['@type']}`);
      for (const n of jsonLdNodes(b)) {
        if (n['@type'] === 'Organization' || n['@type'] === 'FurnitureStore') {
          assert.deepEqual(n.areaServed, VIETNAM, `${route}: ${n['@type']}`);
          if (n['@type'] === 'Organization') assert.deepEqual((({ '@context': _c, ...rest }) => rest)(n), org, `${route}: the same Organization`);
          carriers++;
        } else assert.equal('areaServed' in n, false, `${route}: areaServed on ${n['@type']}`);
      }
    }
  }
  // Positive control: the home Organization and the two workshops on / and /lien-he/.
  assert.ok(carriers >= 1 + 2 * WORKSHOP_ROUTES.length, `areaServed carriers: ${carriers}`);
});

test('every page has exactly one canonical pointing at itself on the www host; og:url matches', () => {
  for (const f of htmlPages().filter((x) => x.endsWith('index.html'))) {
    const root = page(f);
    const canonicals = root.querySelectorAll('link[rel="canonical"]');
    assert.equal(canonicals.length, 1, f);
    const want = `${SITE}${pathOfFile(f)}`;
    assert.equal(canonicals[0].getAttribute('href'), want, f);
    assert.equal(root.querySelector('meta[property="og:url"]')?.getAttribute('content'), want, f);
  }
});

const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const sitemapParts = () => locs(readStatic('sitemap-index.xml'));
const sitemapUrls = () => sitemapParts().flatMap((u) => locs(readStatic(toOutputPath(u).slice(1))));
const robotsOf = (f) => page(f).querySelector('meta[name="robots"]')?.getAttribute('content') ?? null;
// Model count of each category, read from the product pages built under it.
const modelCount = (cat) => htmlPages().filter((f) => f.startsWith(`san-pham/${cat}/`) && f !== `san-pham/${cat}/index.html`).length;

test('sitemap lists every indexable page on the www host: the 29 products exactly, blog only once published', () => {
  const parts = sitemapParts();
  assert.ok(parts.length >= 1);
  for (const u of parts) assert.ok(staticFiles().includes(toOutputPath(u).slice(1)), `${u} missing`);
  const urls = sitemapUrls();
  const allUrls = parts.flatMap((u) => [...readStatic(toOutputPath(u).slice(1)).matchAll(/https?:\/\/[^\s"<]+/g)].map((m) => m[0])).filter((u) => !u.startsWith('http://www.sitemaps.org') && !u.startsWith('http://www.w3.org') && !u.startsWith('http://www.google.com'));
  for (const u of [...urls, ...allUrls]) assert.ok(u.startsWith(`${SITE}/`), u);

  const productLocs = urls.filter((u) => /\/san-pham\/[^/]+\/[^/]+\/$/.test(u)).sort();
  assert.deepEqual(productLocs, Object.keys(PRICES).map((k) => `${SITE}/san-pham/${k}/`).sort());
  const cli = execFileSync(process.execPath, ['scripts/catalog.mjs', 'urls'], { cwd: REPO, encoding: 'utf8' }).trim().split('\n').map((p) => `${SITE}${p}`).sort();
  assert.deepEqual(productLocs, cli);

  assert.ok(!urls.some((u) => /\/studio(\/|$)|\/404/.test(new URL(u).pathname)), 'no studio or 404');
  const blogPages = htmlPages().filter((f) => f.startsWith('blog/') && !/noindex/.test(robotsOf(f) ?? ''));
  const blogLocs = urls.filter((u) => /^\/blog\//.test(new URL(u).pathname));
  assert.deepEqual(blogLocs.sort(), blogPages.map((f) => `${SITE}${pathOfFile(f)}`).sort(), 'blog: /blog/ and the published posts, never a draft');
  if (blogPages.length > 0) assert.ok(blogLocs.includes(`${SITE}/blog/`), 'a published post makes /blog/ indexable');
  const indexable = htmlPages().filter((f) => f.endsWith('index.html') && !/noindex/.test(robotsOf(f) ?? '')).map((f) => `${SITE}${pathOfFile(f)}`);
  assert.deepEqual([...new Set(urls)].sort(), [...indexable, `${SITE}/lien-he/`].sort());
  // /, hub, every category with at least one model, the 29 products, /bo-suu-tap/, /lien-he/,
  // /theo-kieu-quan/, the two policy pages (/chinh-sach-giao-hang/, /chinh-sach-bao-hanh/),
  // /blog/ with its posts once one is published, and /san-pham/ghe-xep/ while that landing
  // is indexable (it is not a category: its models stay under ghế cafe).
  const listedCategories = Object.keys(CATEGORIES).filter((c) => modelCount(c) > 0).length;
  const foldingLanding = urls.includes(`${SITE}/san-pham/ghe-xep/`) ? 1 : 0;
  assert.equal(urls.length, 2 + listedCategories + 29 + 3 + 2 + blogPages.length + foldingLanding, `categories with models: ${listedCategories}, blog pages: ${blogPages.length}, ghế xếp: ${foldingLanding}`);
  for (const p of ['/chinh-sach-giao-hang/', '/chinh-sach-bao-hanh/']) assert.ok(urls.includes(`${SITE}${p}`), `${p} in the sitemap`);
});

test('built post pages are exactly the published posts; one BlogPosting on each (canonical URL, breadcrumb Trang chủ > Blog > title, og:type article), none on any other page', () => {
  const sources = readdirSync(path.join(REPO, 'src/content/blog')).filter((f) => f.endsWith('.md'));
  const published = sources.map((f) => blogPostSchema.parse(parsePost(readFileSync(path.join(REPO, 'src/content/blog', f), 'utf8')).frontmatter)).filter((d) => !d.draft).map((d) => d.slug);
  const pages = htmlPages();
  const postFiles = pages.filter((f) => /^blog\/[^/]+\/index\.html$/.test(f));
  assert.deepEqual([...postFiles].sort(), published.map((s) => `blog/${s}/index.html`).sort(), 'one post page per published post, none otherwise');
  for (const f of ['index.html', 'blog/index.html', ...productFiles]) assert.ok(pages.includes(f), `${f} not built`);
  assert.ok(pages.length > productFiles.length + 1, `pages inspected: ${pages.length}`);
  for (const f of pages) {
    const root = page(f);
    const posts = ofType(root, 'BlogPosting');
    assert.equal(posts.length, postFiles.includes(f) ? 1 : 0, f);
    if (!postFiles.includes(f)) continue;
    const url = `${SITE}${pathOfFile(f)}`;
    const h1 = root.querySelector('h1').text.trim();
    assert.equal(posts[0].headline, h1, f);
    assert.equal(posts[0].mainEntityOfPage['@id'], url, f);
    assert.equal(posts[0].inLanguage, 'vi', f);
    assert.equal(root.querySelector('meta[property="og:type"]')?.getAttribute('content'), 'article', f);
    const [crumbs] = ofType(root, 'BreadcrumbList');
    assert.deepEqual(crumbs.itemListElement.map((i) => i.name), ['Trang chủ', 'Blog', h1], f);
    assert.deepEqual(crumbs.itemListElement.map((i) => i.item), [`${SITE}/`, `${SITE}/blog/`, url], f);
  }
});

test('a category with no model is built but noindex,follow and out of the sitemap; with models it is indexed and listed', () => {
  const urls = sitemapUrls();
  for (const cat of Object.keys(CATEGORIES)) {
    const f = `san-pham/${cat}/index.html`;
    assert.ok(staticFiles().includes(f), `${cat}: page is built`);
    const n = modelCount(cat);
    assert.equal(page(f).querySelector('[data-product-count]').text.trim(), String(n), cat);
    const listed = urls.includes(`${SITE}/san-pham/${cat}/`);
    if (n === 0) {
      assert.equal(robotsOf(f), 'noindex,follow', `${cat}: empty category robots`);
      assert.equal(listed, false, `${cat}: empty category not in the sitemap`);
    } else {
      assert.equal(robotsOf(f), null, `${cat}: ${n} models, no robots meta`);
      assert.equal(listed, true, `${cat}: ${n} models, in the sitemap`);
    }
  }
});

test('robots.txt allows crawling and points at the www sitemap', () => {
  const robots = readStatic('robots.txt');
  const lines = robots.split('\n').map((l) => l.trim());
  assert.deepEqual(lines.filter((l) => l.startsWith('Sitemap:')), [`Sitemap: ${SITE}/sitemap-index.xml`]);
  assert.ok(lines.includes('User-agent: *') && lines.includes('Allow: /') && lines.includes('Disallow: /api/'));
  assert.ok(!lines.includes('Disallow: /'));
  assert.doesNotMatch(robots, /\.vn|sanity|studio/i);
});
