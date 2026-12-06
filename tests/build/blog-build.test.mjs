// Real `astro build` runs with blog posts: the fixtures of tests/fixtures/blog are copied into
// src/content/blog of a throwaway copy of the working tree (never into the repo, so no test post
// can reach a production build). A published post is built with its table of contents, FAQ,
// related models, quote block, BlogPosting + BreadcrumbList and a sitemap entry; the draft is not
// built anywhere; a published post with a placeholder fails the build naming file and text. The
// content gate also runs on the BUILT HTML of the post body: clean for the fixture, flagged once a
// forbidden sentence is in it; and the build's own gate (on `entry.rendered.html`) flags cases only
// rendered HTML shows (inline HTML, an entity line break).
// The copy gets its own node_modules/.astro (Astro's content cache): the packages are linked one by
// one, so no fixture entry is ever cached in the repo's node_modules.
// Run: pnpm test:build
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { OUTPUT_DIR, STATIC_DIR } from '../helpers/build-output.mjs';
import * as fab from '../helpers/fabricated-content.mjs';
import { checkPublishedPost } from '../../src/lib/blog/content-gate.ts';
import { claimText } from '../../src/lib/shop-policy/shop-policy.ts';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const SITE = 'https://www.noithatminhphuc.com';
const FIXTURES = path.join(REPO, 'tests/fixtures/blog');
const POST = 'bai-mau-kiem-thu';
const DRAFT = 'bai-nhap-kiem-thu';

let root;
const contentDir = () => path.join(root, 'src/content/blog');

before(() => {
  root = mkdtempSync(path.join(tmpdir(), 'blog-build-'));
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: REPO, encoding: 'utf8' }).split('\0').filter(Boolean);
  for (const rel of files) {
    if (!existsSync(path.join(REPO, rel))) continue; // deleted in the working tree
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    cpSync(path.join(REPO, rel), path.join(root, rel));
  }
  // Each package linked, not node_modules itself: Astro writes its content cache (data-store.json)
  // and Vite its cache under node_modules, and those must stay in the copy.
  mkdirSync(path.join(root, 'node_modules'));
  for (const name of readdirSync(path.join(REPO, 'node_modules')).filter((n) => n !== '.astro' && n !== '.vite')) {
    symlinkSync(path.join(REPO, 'node_modules', name), path.join(root, 'node_modules', name));
  }
});

const repoCache = path.join(REPO, 'node_modules/.astro/data-store.json');
after(() => {
  rmSync(root, { recursive: true, force: true });
  const cached = existsSync(repoCache) ? readFileSync(repoCache, 'utf8') : '';
  assert.ok(!cached.includes(POST) && !cached.includes(DRAFT), "no fixture post in the repo's content cache");
});

/** Puts exactly `posts` ({ name: source }) in the copy's src/content/blog and builds from the snapshot. */
function build(posts) {
  rmSync(contentDir(), { recursive: true, force: true });
  mkdirSync(contentDir(), { recursive: true });
  for (const [name, source] of Object.entries(posts)) writeFileSync(path.join(contentDir(), name), source);
  rmSync(path.join(root, OUTPUT_DIR), { recursive: true, force: true });
  const child = spawn('node_modules/.bin/astro', ['build'], {
    cwd: root,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ASTRO_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const { promise, resolve } = Promise.withResolvers();
  child.on('close', (code) => resolve({ code, log }));
  return promise;
}

const fixture = (name) => readFileSync(path.join(FIXTURES, name), 'utf8');
const out = (rel) => path.join(root, STATIC_DIR, rel);
const html = (rel) => parse(readFileSync(out(rel), 'utf8'));
const ld = (doc) => doc.querySelectorAll('script[type="application/ld+json"]').map((s) => JSON.parse(s.textContent));
const sitemapLocs = () => readdirSync(out('')).filter((f) => /^sitemap-\d+\.xml$/.test(f))
  .flatMap((f) => [...readFileSync(out(f), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));

test('a published post is built with its parts and listed; the draft is built nowhere', async () => {
  const run = await build({ [`${POST}.md`]: fixture(`${POST}.md`), [`${DRAFT}.md`]: fixture(`${DRAFT}.md`) });
  assert.equal(run.code, 0, run.log.slice(-3000));

  assert.ok(!existsSync(out(`blog/${DRAFT}`)), 'no page for the draft');
  const doc = html(`blog/${POST}/index.html`);
  const url = `${SITE}/blog/${POST}/`;
  assert.equal(doc.querySelector('title').text, 'Bài mẫu kiểm thử: chọn ghế cho quán nhỏ theo chỗ ngồi | Nội Thất Minh Phúc', 'seoTitle is the <title>');
  assert.equal(doc.querySelector('h1').text.trim(), 'Bài mẫu kiểm thử: chọn ghế cho quán nhỏ');
  assert.equal(doc.querySelector('link[rel="canonical"]').getAttribute('href'), url);
  assert.equal(doc.querySelector('meta[property="og:type"]').getAttribute('content'), 'article');
  assert.equal(doc.querySelector('meta[property="article:published_time"]').getAttribute('content'), '2026-12-01T00:00:00.000Z');
  assert.equal(doc.querySelector('meta[name="robots"]'), null);
  assert.deepEqual(doc.querySelectorAll('[data-post-date] time').map((t) => t.getAttribute('datetime')), ['2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z']);

  const visible = doc.querySelectorAll('nav[aria-label="Breadcrumb"] li').map((li) => li.text.replace(/\s+/g, ' ').trim());
  assert.deepEqual(visible, ['Trang chủ', 'Blog', 'Bài mẫu kiểm thử: chọn ghế cho quán nhỏ']);

  const toc = doc.querySelectorAll('nav[aria-label="Mục lục"] a');
  assert.deepEqual(toc.map((a) => a.text.trim()), ['Đếm chỗ ngồi trước', 'Quán vỉa hè', 'Bảng gợi ý']);
  for (const a of toc) assert.ok(doc.querySelector(`[data-post-body] [id="${a.getAttribute('href').slice(1)}"]`), `TOC target ${a.getAttribute('href')}`);
  assert.ok(doc.querySelector('[data-post-body] table'), 'Markdown table rendered');

  assert.deepEqual(doc.querySelectorAll('details summary').map((s) => s.childNodes[0].text.trim()), ['Nên chọn ghế trước hay bàn trước?']);
  assert.deepEqual(doc.querySelectorAll('[data-product-card] > a').map((a) => a.getAttribute('href')), ['/san-pham/ghe-cafe/ghe-camping/', '/san-pham/ban-cafe/ban-tra-chanh/']);
  assert.ok(doc.querySelector('#bao-gia [data-quote-open]'), 'quote block');
  assert.ok(doc.querySelector('#bao-gia a[href="https://zalo.me/0799169486"]'), 'Zalo link');

  const blocks = ld(doc);
  const posting = blocks.filter((b) => b['@type'] === 'BlogPosting');
  assert.equal(posting.length, 1);
  assert.equal(posting[0].headline, 'Bài mẫu kiểm thử: chọn ghế cho quán nhỏ');
  assert.deepEqual(posting[0].mainEntityOfPage, { '@type': 'WebPage', '@id': url });
  assert.equal(posting[0].datePublished, '2026-12-01T00:00:00.000Z');
  assert.equal(posting[0].dateModified, '2026-12-02T00:00:00.000Z');
  assert.equal(posting[0].inLanguage, 'vi');
  assert.equal(posting[0].publisher['@type'], 'Organization');
  // The shop's Organization as author and publisher serves Việt Nam; the breadcrumb does not.
  for (const who of ['author', 'publisher']) assert.deepEqual(posting[0][who].areaServed, { '@type': 'Country', name: 'Việt Nam' }, who);
  assert.doesNotMatch(JSON.stringify(blocks.filter((b) => b['@type'] !== 'BlogPosting')), /areaServed/);
  const crumbs = blocks.filter((b) => b['@type'] === 'BreadcrumbList');
  assert.equal(crumbs.length, 1);
  assert.deepEqual(crumbs[0].itemListElement.map((i) => i.item), [`${SITE}/`, `${SITE}/blog/`, url]);
  assert.doesNotMatch(JSON.stringify(blocks), /LocalBusiness|openingHours|PostalAddress|"price"|Offer/);
  assert.deepEqual(fab.findFabricated(doc.querySelector('main').text), []);

  // Whole output: the fixture is the only post page, and the only page with a BlogPosting.
  const pages = readdirSync(out(''), { recursive: true }).map(String).filter((f) => f.endsWith('.html')).map((f) => f.split(path.sep).join('/'));
  assert.deepEqual(pages.filter((f) => /^blog\/[^/]+\/index\.html$/.test(f)), [`blog/${POST}/index.html`]);
  assert.ok(pages.length > 30 && pages.includes('index.html') && pages.includes('blog/index.html'), `pages inspected: ${pages.length}`);
  const postings = (f) => JSON.stringify(ld(html(f))).match(/"@type":"BlogPosting"/g)?.length ?? 0;
  for (const f of pages) assert.equal(postings(f), f === `blog/${POST}/index.html` ? 1 : 0, f);

  // The gate on the built post body: clean, and a forbidden sentence added to it is flagged.
  const body = doc.querySelector('[data-post-body]').innerHTML;
  const builtGate = (html) => checkPublishedPost({ file: `dist/blog/${POST}/index.html`, html, frontmatter: [] }, fab);
  assert.deepEqual(builtGate(body), []);
  assert.deepEqual(builtGate(`${body}<p>Shop có show<span>room</span>.</p>`).map((i) => [i.rule, i.text, i.claim]), [['policy-claim', 'Shop có showroom.', claimText('noShowroom')]]);

  const list = html('blog/index.html');
  assert.equal(list.querySelector('meta[name="robots"]'), null, '/blog/ is indexable once a post is published');
  assert.deepEqual(list.querySelectorAll('[data-post-list] a').map((a) => a.getAttribute('href')), [`/blog/${POST}/`]);
  assert.ok(!list.toString().includes(DRAFT));

  const locs = sitemapLocs();
  assert.ok(locs.includes(`${SITE}/blog/`) && locs.includes(url), 'sitemap lists /blog/ and the post');
  assert.ok(!locs.some((l) => l.includes(DRAFT)), 'sitemap never lists the draft');
  assert.ok(!readdirSync(out(''), { recursive: true }).some((f) => String(f).includes(DRAFT)), 'no output file for the draft');
});

test('deleting the last post removes its page, though Astro keeps it in its content cache', async () => {
  assert.ok(readFileSync(path.join(root, 'node_modules/.astro/data-store.json'), 'utf8').includes(POST), 'positive control: the previous build cached the post');
  const run = await build({});
  assert.equal(run.code, 0, run.log.slice(-3000));
  assert.deepEqual(readdirSync(out('blog')), ['index.html']);
  assert.match(html('blog/index.html').querySelector('meta[name="robots"]').getAttribute('content'), /noindex/);
  assert.ok(!sitemapLocs().some((l) => l.includes(POST)));
});

test('only drafts: no post page, /blog/ stays noindex and out of the sitemap', async () => {
  const run = await build({ [`${DRAFT}.md`]: fixture(`${DRAFT}.md`) });
  assert.equal(run.code, 0, run.log.slice(-3000));
  assert.deepEqual(readdirSync(out('blog')), ['index.html']);
  assert.match(html('blog/index.html').querySelector('meta[name="robots"]').getAttribute('content'), /noindex/);
  assert.ok(!sitemapLocs().some((l) => new URL(l).pathname.startsWith('/blog')));
});

test('a published post with a placeholder or a policy sentence fails the build, naming file and text', async () => {
  const published = fixture(`${DRAFT}.md`).replace('draft: true', 'draft: false').replace('  - mau-khong-co-trong-catalog', '  - ghe-la')
    + '\nĐặt <em>cọc</em> 30%.\n\nBảo hành&NewLine;2 năm.\n';
  const run = await build({ [`${DRAFT}.md`]: published });
  assert.notEqual(run.code, 0);
  assert.match(run.log, /blog posts invalid/);
  assert.match(run.log, /src\/content\/blog\/bai-nhap-kiem-thu\.md: placeholder "\[CẦN XÁC NHẬN: phí giao hàng\]"/);
  for (const line of [
    `src/content/blog/bai-nhap-kiem-thu.md: policy-claim "có showroom" in: Phí giao hàng: [CẦN XÁC NHẬN: phí giao hàng]. Shop có showroom ở Hà Nội. (src/data/shop-policy.json: "${claimText('noShowroom')}")`,
    `src/content/blog/bai-nhap-kiem-thu.md: policy-claim "Đặt cọc" in: Đặt cọc 30%. (src/data/shop-policy.json: "${claimText('depositLargeOrCustom')}")`,
    `src/content/blog/bai-nhap-kiem-thu.md: policy-claim "Bảo hành 2 năm" in: Bảo hành 2 năm. (src/data/shop-policy.json: "${claimText('warranty')}")`,
  ]) assert.ok(run.log.includes(line), `${line}\n---\n${run.log.slice(-3000)}`);
  assert.doesNotMatch(run.log, /gate-error/, 'the gate read entry.rendered.html');
});

test('a published post naming a model outside the catalog fails the build', async () => {
  const post = fixture(`${POST}.md`).replace('  - ban-tra-chanh', '  - ban-khong-co');
  const run = await build({ [`${POST}.md`]: post });
  assert.notEqual(run.code, 0);
  assert.match(run.log, /src\/content\/blog\/bai-mau-kiem-thu\.md: relatedProducts "ban-khong-co" is not a catalog model/);
});

test('the post date: only updatedAt shows "Cập nhật <date>"; neither date shows none', async () => {
  const updatedOnly = fixture(`${POST}.md`).replace('publishedAt: 2026-12-01', 'publishedAt:');
  const undated = updatedOnly.replace('updatedAt: 2026-12-02', 'updatedAt:').replace(`slug: ${POST}`, () => `slug: ${POST}-khong-ngay`);
  const run = await build({ [`${POST}.md`]: updatedOnly, [`${POST}-khong-ngay.md`]: undated });
  assert.equal(run.code, 0, run.log.slice(-3000));

  const doc = html(`blog/${POST}/index.html`);
  const date = doc.querySelector('[data-post-date]');
  assert.ok(date, 'a date is shown when only updatedAt is set');
  assert.equal(date.text.replace(/\s+/g, ' ').trim(), 'Cập nhật 2 tháng 12, 2026');
  assert.deepEqual(date.querySelectorAll('time').map((t) => t.getAttribute('datetime')), ['2026-12-02T00:00:00.000Z']);
  assert.equal(doc.querySelector('meta[property="article:published_time"]'), null);
  assert.equal(doc.querySelector('meta[property="article:modified_time"]').getAttribute('content'), '2026-12-02T00:00:00.000Z');
  const posting = ld(doc).find((b) => b['@type'] === 'BlogPosting');
  assert.equal(posting.dateModified, '2026-12-02T00:00:00.000Z');
  assert.equal(posting.datePublished, undefined);

  const none = html(`blog/${POST}-khong-ngay/index.html`);
  assert.equal(none.querySelector('[data-post-date]'), null, 'no date when neither is set');
  assert.equal(none.querySelector('meta[property="article:modified_time"]'), null);
});
