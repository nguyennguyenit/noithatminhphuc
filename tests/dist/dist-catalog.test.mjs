// Static catalog output: one page per pinned model with the POS "từ" price, real options,
// working links, no Sanity/demo/supplier traces, removed demo URLs answered by 404 or 301.
// Acceptance: reports/fable-acceptance-dot2.md B3, B9, B10, B20. Constants are written by hand.
// Run: env -u PANCAKE_POS_SHOP_API_KEY pnpm build && pnpm test:dist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parsePost } from '../helpers/blog-fixtures.mjs';
import { locationFor, parseRedirects, redirectFor } from '../helpers/cloudflare-rules.mjs';
import { blogPostSchema } from '../../src/lib/blog/schema.ts';
import { parse } from 'node-html-parser';
import { CATEGORIES } from '../../src/lib/catalog/taxonomy.ts';
import { studioImagesFor } from '../../src/lib/catalog/studio-images.ts';
import { REPO, assertFreshBuild, builtPages, existsInOutput, htmlPages, jsonLdBlocks, jsonLdNodes, page, pathOfFile, readStatic, readableText, staticFiles } from './dist-helpers.mjs';

// The old outdoor category: never had a model, the shop sells no outdoor furniture; no page now.
const OUTDOOR = 'ban-ghe-ngoai-troi';

assertFreshBuild();

// slug -> [category, "từ" price]
const EXPECTED = {
  'ghe-cnc': ['ghe-cafe', 130000],
  'ghe-cnc-lo-oval': ['ghe-cafe', 145000],
  'ghe-la': ['ghe-cafe', 115000],
  'ghe-kim-cuong': ['ghe-cafe', 135000],
  'ghe-1-manh': ['ghe-cafe', 150000],
  'ghe-3-manh': ['ghe-cafe', 155000],
  'ghe-3-manh-ong-vuong': ['ghe-cafe', 150000],
  'ghe-sport': ['ghe-cafe', 185000],
  'ghe-inox-cao-luoi': ['ghe-cafe', 108000],
  'ghe-inox-cao-vai': ['ghe-cafe', 105000],
  'ghe-inox-thap-luoi': ['ghe-cafe', 100000],
  'ghe-inox-lung-thap-vai': ['ghe-cafe', 95000],
  'ghe-lo-xo-cao': ['ghe-cafe', 115000],
  'ghe-lo-xo-cao-co-tay-tua': ['ghe-cafe', 160000],
  'ghe-lo-xo-thap': ['ghe-cafe', 105000],
  'ghe-ban-luoi': ['ghe-cafe', 140000],
  'ghe-ban-luoi-vuong-chu-thap': ['ghe-cafe', 155000],
  'ghe-ban-nem': ['ghe-cafe', 150000],
  'ghe-camping': ['ghe-cafe', 155000],
  'ghe-sat-vai-bo': ['ghe-cafe', 105000],
  'ghe-bar-90cm': ['ghe-cafe', 240000],
  'ban-tra-chanh': ['ban-cafe', 88000],
  'ban-cnc': ['ban-cafe', 115000],
  'ban-cnc-canh-vuong': ['ban-cafe', 145000],
  'ban-la': ['ban-cafe', 115000],
  'ban-gia-day': ['ban-cafe', 135000],
  'ban-da-giac': ['ban-cafe', 155000],
  'xe-quay-cafe': ['xe-quay-cafe', 2972000],
  'luoi-ghe-lo-xo-cao': ['phu-kien', 55000],
};
const CATEGORY_COUNTS = { 'ghe-cafe': 21, 'ban-cafe': 6, 'xe-quay-cafe': 1, 'phu-kien': 1 };
const OPTIONS = {
  'ghe-3-manh': [['Đen', 155000], ['Xám', 160000]],
  'ghe-ban-luoi': [['Tiêu chuẩn', 140000], ['Màu trắng', 140000]],
  'ghe-camping': [['Tiêu chuẩn', 155000], ['Màu sáng', 155000], ['Size L', 175000]],
  'ban-gia-day': [['Tiêu chuẩn', 135000], ['Màu lạ (cam, xanh, trắng, hồng)', 145000]],
  'ban-cnc-canh-vuong': [['40x60', 145000], ['50x70', 190000], ['50x90', 270000]],
};
const TITLES = {
  'ghe-camping': 'Ghế Camping',
  'xe-quay-cafe': 'Xe quầy cafe',
  'ghe-inox-cao-luoi': 'Ghế inox cao - lưới',
  'ban-cnc-canh-vuong': 'Bàn CNC cạnh vuông',
  'luoi-ghe-lo-xo-cao': 'Lưới ghế lò xo cao',
};

const productFile = (slug) => `san-pham/${EXPECTED[slug][0]}/${slug}/index.html`;
const vnd = (n) => new Intl.NumberFormat('vi-VN').format(n);
const slugOfHref = (href) => href.match(/^\/san-pham\/[a-z-]+\/([a-z0-9-]+)\/$/)?.[1];
const insideLink = (el) => {
  for (let p = el.parentNode; p; p = p.parentNode) if (p.rawTagName === 'a') return true;
  return false;
};

test('one page per pinned model (29, split 21/6/1/1), plus hub and 4 categories; demo product paths gone', () => {
  const products = htmlPages().filter((f) => /^san-pham\/[^/]+\/[^/]+\/index\.html$/.test(f)).sort();
  assert.deepEqual(products, Object.keys(EXPECTED).map(productFile).sort());
  for (const [cat, n] of Object.entries(CATEGORY_COUNTS)) assert.equal(products.filter((f) => f.startsWith(`san-pham/${cat}/`)).length, n, cat);
  for (const f of ['san-pham/index.html', ...Object.keys(CATEGORY_COUNTS).map((c) => `san-pham/${c}/index.html`)]) assert.ok(staticFiles().includes(f), f);
  assert.deepEqual(Object.keys(CATEGORIES).sort(), Object.keys(CATEGORY_COUNTS).sort());
  assert.ok(!staticFiles().some((f) => f.startsWith('san-pham/ghe/')), 'no page under san-pham/ghe/');
});

test('the removed outdoor category: no page, no link on any page, not in the sitemap, its URLs 301 to /san-pham/', async () => {
  assert.deepEqual(staticFiles().filter((f) => f.startsWith(`san-pham/${OUTDOOR}/`) || f.startsWith(`san-pham/${OUTDOOR}.`)), [], 'no file under the outdoor category');
  const pages = await builtPages();
  assert.ok(pages.size >= 35 && pages.has('/lien-he'), `positive control: ${pages.size} pages read`);
  const linked = [];
  for (const [route, html] of pages) {
    const root = parse(html);
    for (const a of root.querySelectorAll('a[href]')) if (a.getAttribute('href').includes(OUTDOOR)) linked.push(`${route}: ${a.getAttribute('href')}`);
    assert.doesNotMatch(readableText(root), /bàn ghế ngoài trời/iu, `${route}: still names the outdoor category`);
  }
  assert.deepEqual(linked, []);
  const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const sitemap = locs(readStatic('sitemap-index.xml')).flatMap((u) => locs(readStatic(new URL(u).pathname.slice(1))));
  assert.ok(sitemap.length > 30, `positive control: sitemap urls ${sitemap.length}`);
  assert.deepEqual(sitemap.filter((u) => u.includes(OUTDOOR)), []);
  for (const from of [`/san-pham/${OUTDOOR}`, `/san-pham/${OUTDOOR}/`, `/san-pham/${OUTDOOR}/ban-ghe-cnc`]) {
    assert.equal(redirectFor(from)?.status, 301, from);
    assert.equal(locationFor(from), '/san-pham/', from);
  }
  assert.ok(existsInOutput('/san-pham/') && !redirectFor('/san-pham/'), '/san-pham/ is a page, one hop');
  for (const f of htmlPages()) assert.doesNotMatch(readableText(page(f)), /Infinity|NaN/, f);
});

test('each product page shows exactly one "từ" price, equal to the POS minimum', () => {
  for (const [slug, [, price]] of Object.entries(EXPECTED)) {
    const els = page(productFile(slug)).querySelectorAll('[data-price-from]').filter((el) => !insideLink(el));
    const values = [...new Set(els.map((el) => el.getAttribute('data-price-from')))];
    assert.deepEqual(values, [String(price)], slug);
    assert.ok(els.every((el) => el.text.includes(vnd(price))), `${slug}: visible price ${vnd(price)}`);
  }
});

test('every product card (home, hub, categories, related) carries the price of the model it links to', () => {
  const pages = ['index.html', 'san-pham/index.html', ...Object.keys(CATEGORY_COUNTS).map((c) => `san-pham/${c}/index.html`), ...Object.keys(EXPECTED).map(productFile)];
  let cards = 0;
  for (const f of pages) {
    for (const a of page(f).querySelectorAll('a[href^="/san-pham/"]')) {
      const price = a.querySelector('[data-price-from]');
      if (!price) continue;
      const slug = slugOfHref(a.getAttribute('href'));
      assert.ok(slug && EXPECTED[slug], `${f}: card links to ${a.getAttribute('href')}`);
      assert.equal(price.getAttribute('data-price-from'), String(EXPECTED[slug][1]), `${f}: card ${slug}`);
      cards++;
    }
  }
  assert.ok(cards >= 29 + 29, `cards checked: ${cards}`);
});

test('category pages list exactly their models and count them', () => {
  for (const [cat, n] of Object.entries(CATEGORY_COUNTS)) {
    const root = page(`san-pham/${cat}/index.html`);
    const hrefs = root.querySelectorAll('#product-grid a').map((a) => a.getAttribute('href')).sort();
    const want = Object.entries(EXPECTED).filter(([, [c]]) => c === cat).map(([s]) => `/san-pham/${cat}/${s}/`).sort();
    assert.deepEqual(hrefs, want, cat);
    assert.equal(root.querySelector('[data-product-count]')?.text.trim(), String(n), cat);
  }
});

test('exactly the 5 models with options show them, with the hand-checked labels and prices', () => {
  for (const slug of Object.keys(EXPECTED)) {
    const rows = page(productFile(slug)).querySelectorAll('[data-option]').map((tr) => [tr.querySelector('[data-option-label]').text.trim(), Number(tr.querySelector('[data-option-price]').getAttribute('data-option-price'))]);
    assert.deepEqual(rows, OPTIONS[slug] ?? [], slug);
  }
});

test('h1 = Product name = start of <title>; titles unique, single brand suffix; descriptions present', () => {
  const titles = new Set();
  for (const slug of Object.keys(EXPECTED)) {
    const root = page(productFile(slug));
    const h1 = root.querySelector('h1').text.trim();
    const product = jsonLdBlocks(root).flatMap(jsonLdNodes).find((n) => n['@type'] === 'Product');
    const title = root.querySelector('title').text;
    assert.equal(product.name, h1, slug);
    assert.ok(title.startsWith(`${h1} | `), `${slug}: ${title}`);
    if (TITLES[slug]) assert.equal(h1, TITLES[slug]);
    titles.add(title);
  }
  assert.equal(titles.size, 29);
  for (const f of htmlPages()) {
    const root = page(f);
    assert.ok(!root.querySelector('title').text.includes('| Nội Thất Minh Phúc | Nội Thất Minh Phúc'), f);
    assert.ok(root.querySelector('meta[name="description"]')?.getAttribute('content')?.trim(), `${f}: meta description`);
  }
});

test('images have alt and size; on product pages only the first one loads eagerly', () => {
  for (const f of htmlPages()) {
    for (const img of page(f).querySelectorAll('img')) {
      for (const a of ['alt', 'width', 'height']) assert.ok(img.hasAttribute(a), `${f}: <img src=${img.getAttribute('src')}> lacks ${a}`);
    }
  }
  for (const slug of Object.keys(EXPECTED)) {
    const imgs = page(productFile(slug)).querySelectorAll('main img');
    assert.ok(imgs.length >= 1, slug);
    assert.notEqual(imgs[0].getAttribute('loading'), 'lazy', `${slug}: first image`);
    assert.ok(imgs.slice(1).every((i) => i.getAttribute('loading') === 'lazy'), `${slug}: later images lazy`);
    // A model with studio photos shows the first one (src/lib/catalog/studio-images.ts); the others a POS photo.
    const src = imgs[0].getAttribute('src');
    const studio = studioImagesFor(slug)[0];
    assert.ok(studio ? src === studio : src.startsWith('https://content.pancake.vn/'), `${slug}: ${src}`);
  }
});

test('product pages offer "Liên hệ đặt hàng" for that model and the real Zalo chat; no placeholder social links', () => {
  for (const slug of Object.keys(EXPECTED)) {
    const root = page(productFile(slug));
    assert.ok(root.querySelector(`a[href="/lien-he/?san-pham=${slug}"]`), `${slug}: contact link`);
    assert.ok(root.querySelector('a[href="https://zalo.me/0799169486"]'), `${slug}: zalo`);
  }
  for (const f of htmlPages()) {
    const html = readStatic(f);
    for (const fake of ['href="https://zalo.me"', 'href="https://facebook.com"', 'href="https://instagram.com"']) assert.ok(!html.includes(fake), `${f}: ${fake}`);
  }
});

test('no Sanity, .vn domain, fixture, supplier code or POS display id anywhere in the output bytes', () => {
  const recording = JSON.parse(readFileSync(path.join(REPO, 'tests/fixtures/pos/pos-public-variations-2026-12-01.json'), 'utf8'));
  const displayIds = recording.variations.map((v) => v.display_id).filter((d) => typeof d === 'string' && d.trim());
  assert.equal(displayIds.length, 101, 'positive control');
  // Text files only: binary images can contain any byte pair (a PNG chunk matched \bHL\b).
  const files = staticFiles().filter((f) => /\.(html|xml|txt|js|mjs|css|json|svg|webmanifest)$/.test(f));
  assert.ok(files.length > 30);
  for (const f of files) {
    const bytes = readStatic(f);
    assert.doesNotMatch(bytes, /sanity/i, f);
    assert.doesNotMatch(bytes, /noithatminhphuc\.vn|content\.pancake\.vn\/fixture\/|fx-\d{3}/, f);
    assert.doesNotMatch(bytes, /\b(BQ|BTD|HL|PAK)\b/, f);
    for (const d of displayIds) assert.ok(!bytes.includes(d), `${f}: ${d}`);
  }
  assert.ok(files.includes('catalog-public.json') && files.includes('build-info.json'), 'both public JSON files are scanned (rebuild batch)');
});

const redirects = parseRedirects();

/** A slash rule sends a page's slash-less URL to the page: its destination is its source plus `/`. */
const isSlashRule = (r) => r.destination === `${r.source}/`;
const hasPlaceholder = (s) => /:[A-Za-z]\w*|\*/.test(s);

test('public/_redirects: every rule is an explicit 301 in Cloudflare syntax, dynamic rules paired, copied to the output', () => {
  assert.deepEqual(redirects.map((r) => r.source).sort(), [
    '/blog', '/bo-suu-tap', '/chinh-sach-bao-hanh', '/chinh-sach-giao-hang', '/cong-trinh',
    '/san-pham', `/san-pham/${OUTDOOR}`, `/san-pham/${OUTDOOR}/`, `/san-pham/${OUTDOOR}/:slug`, `/san-pham/${OUTDOOR}/:slug/`, '/san-pham/:category', '/san-pham/:category/:slug',
    '/san-pham/ghe', '/san-pham/ghe/', '/san-pham/tat-ca', '/san-pham/tat-ca/', '/sitemap.xml', '/studio', '/studio/*', '/theo-kieu-quan',
  ].sort());
  for (const r of redirects) {
    assert.equal(r.status, 301, `${r.raw}: status must be written (Cloudflare default is 302)`);
    assert.doesNotMatch(r.raw, /:path\*|\(\.\*\)/, r.raw);
    const dyn = r.source.search(/\/(\*|:[A-Za-z])/);
    if (dyn !== -1 && !isSlashRule(r)) {
      const base = redirects.find((b) => b.source === r.source.slice(0, dyn));
      assert.ok(base, `${r.source} has no ${r.source.slice(0, dyn)} line`);
      assert.equal(base.destination, r.destination, r.source);
    }
  }
  for (const name of ['_redirects', '_headers']) {
    assert.equal(readStatic(name), readFileSync(path.join(REPO, 'public', name), 'utf8'), `${name} in the static output`);
  }
});

test('redirects land on a page or file in one hop and never cover a page that exists (no loop)', () => {
  for (const r of redirects.filter((x) => !hasPlaceholder(x.destination))) {
    assert.ok(existsInOutput(r.destination), `${r.source} -> ${r.destination} missing`);
    assert.equal(redirectFor(r.destination), null, `${r.source} -> ${r.destination} redirects again`);
  }
  assert.equal(locationFor('/sitemap.xml'), '/sitemap-index.xml');
  assert.ok(staticFiles().includes('sitemap-index.xml'), '/sitemap.xml lands on the sitemap file the build writes');
  const shadowed = htmlPages().map(pathOfFile).filter((p) => redirectFor(p));
  assert.deepEqual(shadowed, []);
});

test('every built page answers its slash-less URL with one 301 to itself; every slash rule serves a built page', () => {
  const pages = htmlPages().filter((f) => f.endsWith('/index.html')).map(pathOfFile);
  assert.ok(pages.length > 30, `pages: ${pages.length}`);
  const missing = pages.filter((p) => locationFor(p.slice(0, -1)) !== p);
  assert.deepEqual(missing.map((p) => `${p.slice(0, -1)} ${p} 301`), [], 'add these lines to public/_redirects');
  for (const p of pages) assert.equal(redirectFor(p.slice(0, -1)).status, 301, p);
  for (const r of redirects.filter(isSlashRule)) {
    assert.ok(pages.some((p) => redirectFor(p.slice(0, -1), redirects) === r), `${r.raw}: no built page uses this rule`);
  }
});

test('no rule matches a static file that is not a page (robots.txt, sitemaps, JSON, images, scripts)', () => {
  const files = staticFiles().filter((f) => !f.endsWith('.html')).map((f) => `/${f}`);
  for (const f of ['/robots.txt', '/sitemap-index.xml', '/catalog-public.json', '/build-info.json']) assert.ok(files.includes(f), `positive control: ${f} built`);
  assert.ok(files.some((f) => f.startsWith('/images/')), 'positive control: images');
  assert.deepEqual(files.filter((f) => redirectFor(f)), []);
});

// Where each old URL lands is decided by public/_redirects alone: tests/cloudflare-static-rules.test.mjs.

test('every internal link in the static output reaches a page or the SSR contact page directly, at its trailing-slash URL (no redirect hop)', () => {
  const broken = [];
  const pages = htmlPages();
  let checked = 0;
  for (const f of pages) {
    for (const a of page(f).querySelectorAll('a[href^="/"]')) {
      const href = a.getAttribute('href');
      if (href.startsWith('//')) continue;
      checked++;
      const p = href.split(/[?#]/)[0];
      const isFile = /\.[A-Za-z0-9]+$/.test(p);
      if ((p === '/lien-he/' || existsInOutput(p)) && (isFile || p.endsWith('/')) && !redirectFor(p)) continue;
      broken.push(`${f}: ${href}`);
    }
  }
  assert.ok(pages.length > 0, 'no HTML page in the static output: no link was checked');
  assert.ok(checked > 0, 'no internal href in the static output: no link was checked');
  assert.deepEqual([...new Set(broken)], []);
});

test('same-origin images and icons referenced in head and JSON-LD exist', () => {
  for (const f of htmlPages()) {
    const root = page(f);
    const refs = [
      root.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      ...root.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').map((l) => l.getAttribute('href')),
      ...jsonLdBlocks(root).flatMap(jsonLdNodes).map((n) => n.logo).filter(Boolean),
    ].filter(Boolean);
    assert.ok(refs.length >= 2, f);
    for (const ref of refs) {
      const u = new URL(ref, 'https://www.noithatminhphuc.com');
      if (u.origin === 'https://content.pancake.vn') continue; // product photo as link preview
      assert.equal(u.origin, 'https://www.noithatminhphuc.com', `${f}: ${ref}`);
      assert.ok(existsInOutput(u.pathname), `${f}: ${ref} missing from output`);
    }
  }
});

test('/blog/ lists exactly the published posts of src/content/blog (drafts never built); empty, it is noindex', () => {
  const sources = readdirSync(path.join(REPO, 'src/content/blog')).filter((f) => f.endsWith('.md'));
  const published = sources.map((f) => blogPostSchema.parse(parsePost(readFileSync(path.join(REPO, 'src/content/blog', f), 'utf8')).frontmatter)).filter((d) => !d.draft).map((d) => d.slug);
  const built = staticFiles().map((f) => f.match(/^blog\/([^/]+)\/index\.html$/)?.[1]).filter(Boolean);
  assert.deepEqual(built.sort(), [...published].sort(), 'one page per published post, none for a draft');
  const root = page('blog/index.html');
  const links = root.querySelectorAll('a[href^="/blog/"]').map((a) => a.getAttribute('href')).filter((h) => h !== '/blog/');
  assert.deepEqual(links.sort(), published.map((s) => `/blog/${s}/`).sort());
  const robots = root.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '';
  if (published.length === 0) assert.match(robots, /noindex/);
  else assert.doesNotMatch(robots, /noindex/);
});

test('removed demo URLs (ledger) answer 404 or a single 301 to a real page', () => {
  const ledger = JSON.parse(readFileSync(path.join(REPO, '.cursor/skills/verify-noithatminhphuc/ledger-dynamic-removed.json'), 'utf8'));
  assert.equal(ledger.length, 18);
  assert.equal(new Set(ledger.map((e) => e.id)).size, 18);
  const urls = [...new Set(ledger.map((e) => e.url))];
  assert.equal(urls.length, 9);
  assert.ok(urls.includes(`/san-pham/${OUTDOOR}`), 'the removed outdoor category is a removed URL');
  for (const e of ledger) {
    assert.equal(e.id.replace(/^(link|crawl):/, ''), e.url, e.id);
    assert.ok(e.reason?.trim(), e.id);
    assert.ok(!existsInOutput(`${e.url}/`) && !existsInOutput(e.url), `${e.url} still has a page`);
    const r = redirectFor(e.url);
    if (e.expect === '301') {
      assert.ok(r, e.url);
      assert.equal(r.status, 301, e.url);
      assert.equal(r.destination, e.destination, e.url);
      assert.ok(existsInOutput(r.destination), `${e.url} -> ${r.destination}`);
    } else {
      assert.equal(e.expect, '404', e.id);
      assert.equal(r, null, e.url);
    }
  }
});
