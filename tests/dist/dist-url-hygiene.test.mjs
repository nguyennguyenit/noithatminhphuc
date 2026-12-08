// URL hygiene of the build, as the deployment answers it:
// - the built Worker (wrangler dev --local, tests/helpers/render-on-demand.mjs) answers an unknown
//   path with the 404 page (noindex, links back) and status 404; the slash-less /lien-he with one
//   301 to /lien-he/, query string kept; /api/* and static files as before;
// - the sitemap has a lastmod only for a page that states its content date (a blog post), equal
//   to that date;
// - the header and footer (static pages and the on-demand /lien-he/) never link an empty noindex
//   page (/cong-trinh/ without projects, /blog/ before its first post), and link /blog/ once it is
//   indexable;
// - each policy page has its breadcrumb and BreadcrumbList.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { STATIC_DIR, onDemandRoutes } from '../helpers/build-output.mjs';
import { startBuiltWorker } from '../helpers/render-on-demand.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const STATIC = path.join(ROOT, STATIC_DIR);
const SITE = 'https://www.noithatminhphuc.com';

// One Worker for the file, started by the first test that needs it: a start failure fails each of
// those tests (a failing hook would leave them without a result of their own).
let worker;
const base = async () => (await (worker ??= startBuiltWorker(ROOT))).base;
after(async () => {
  if (worker) await (await worker.catch(() => ({ stop: async () => {} }))).stop();
});
const get = async (pathAndQuery, init = {}) => fetch(new URL(pathAndQuery, await base()), { redirect: 'manual', ...init });

/** Built pages: URL path → HTML (directory pages `x/index.html` as `/x/`, the root as `/`). */
function builtPages() {
  const pages = new Map();
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '_worker.js') walk(file);
      } else if (entry.name === 'index.html') {
        const rel = path.relative(STATIC, dir).split(path.sep).join('/');
        pages.set(rel ? `/${rel}/` : '/', readFileSync(file, 'utf8'));
      }
    }
  };
  walk(STATIC);
  return pages;
}

/** URL paths (trailing slash) of the pages the Worker renders on demand. */
const onDemandPages = () => onDemandRoutes(ROOT).filter((r) => r.type === 'page').map(({ route }) => `${route}/`);

const isNoindex = (root) => /noindex/.test(root.querySelector('meta[name="robots"]')?.getAttribute('content') ?? '');

test('an unknown path: the 404 page, status 404, noindex, with links to products, contact and home', async () => {
  for (const p of ['/khong-co-trang-nay/', '/khong-co-trang-nay', '/blog/khong-co-bai-nay/']) {
    const res = await get(p);
    const html = await res.text();
    assert.equal(res.status, 404, p);
    assert.match(res.headers.get('content-type') ?? '', /^text\/html\b/, p);
    const root = parse(html);
    assert.ok(root.querySelector('[data-not-found]'), `${p}: not the 404 page:\n${html.slice(0, 300)}`);
    assert.ok(isNoindex(root), `${p}: no noindex`);
    const links = root.querySelectorAll('[data-not-found] a').map((a) => a.getAttribute('href'));
    for (const href of ['/san-pham/', '/lien-he/', '/']) assert.ok(links.includes(href), `${p}: no link to ${href} in ${links}`);
  }
});

test('/lien-he: one 301 to /lien-he/, query string kept; /lien-he/ answers 200', async () => {
  for (const [from, to] of [['/lien-he', '/lien-he/'], ['/lien-he?utm_source=facebook&x=1', '/lien-he/?utm_source=facebook&x=1']]) {
    const res = await get(from);
    assert.equal(res.status, 301, from);
    assert.equal(new URL(res.headers.get('location') ?? '', SITE).href, new URL(to, SITE).href, from);
    const next = await get(to);
    assert.equal(next.status, 200, `${to}: one step, no second redirect`);
    assert.match(next.headers.get('content-type') ?? '', /^text\/html\b/, to);
  }
});

test('static files and /api/* are answered as before: no trailing-slash redirect, no 404 page', async () => {
  const robots = await get('/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(await robots.text(), /User-agent/i);
  const products = await get('/san-pham/');
  assert.equal(products.status, 200);
  const slashless = await get('/san-pham');
  assert.equal(slashless.status, 301, 'positive control: public/_redirects still adds the slash to static pages');
  assert.equal(new URL(slashless.headers.get('location') ?? '', SITE).pathname, '/san-pham/');
  // Each endpoint with its own method, no secret: refused by the endpoint, never redirected.
  for (const [p, method] of [['/api/rebuild-cron', 'GET'], ['/api/freshness-cron', 'GET'], ['/api/pos-webhook', 'POST']]) {
    const res = await get(p, { method, body: method === 'POST' ? '{}' : undefined });
    assert.ok(![301, 302, 404].includes(res.status), `${method} ${p}: ${res.status} ${res.headers.get('location') ?? ''}`);
    assert.equal(res.headers.get('location'), null, p);
  }
});

test('sitemap lastmod: only for a page that states its content date, equal to it; never the build date on every URL', () => {
  const pages = builtPages();
  const onDemand = onDemandPages();
  const index = readFileSync(path.join(STATIC, 'sitemap-index.xml'), 'utf8');
  const files = [...index.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => path.join(STATIC, new URL(m[1]).pathname));
  assert.ok(files.length > 0, 'the sitemap index lists no sitemap');
  let urls = 0;
  for (const file of files) {
    for (const [, entry] of readFileSync(file, 'utf8').matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      urls += 1;
      const loc = /<loc>([^<]+)<\/loc>/.exec(entry)?.[1] ?? '';
      const lastmod = /<lastmod>([^<]+)<\/lastmod>/.exec(entry)?.[1];
      const pathname = new URL(loc).pathname;
      const html = pages.get(pathname);
      if (!html) {
        // A page rendered on demand (/lien-he) states no content date.
        assert.ok(onDemand.includes(pathname), `${loc}: no built page`);
        assert.equal(lastmod, undefined, loc);
        continue;
      }
      const head = parse(html);
      const stated = head.querySelector('meta[property="article:modified_time"]')?.getAttribute('content')
        ?? head.querySelector('meta[property="article:published_time"]')?.getAttribute('content');
      assert.equal(lastmod, stated === undefined ? undefined : new Date(stated).toISOString(), loc);
    }
  }
  assert.ok(urls > 10, `only ${urls} sitemap URLs`);
});

test('header and footer never link an empty noindex page; /blog/ is linked once it is indexable', async () => {
  const pages = builtPages();
  const noindex = new Set([...pages].filter(([, html]) => isNoindex(parse(html))).map(([p]) => p));
  assert.ok(pages.has('/blog/'), 'no /blog/ page');
  const blogIndexable = !noindex.has('/blog/');
  for (const p of onDemandPages()) {
    const res = await get(p);
    assert.equal(res.status, 200, p);
    pages.set(p, await res.text());
  }
  let checked = 0;
  for (const [p, html] of pages) {
    const root = parse(html);
    // A blog post's own <header> (inside its <article>) holds the breadcrumb, not the menus.
    const navLinks = [...root.querySelectorAll('header a[href]'), ...root.querySelectorAll('footer a[href]')]
      .filter((a) => !a.closest('article'))
      .map((a) => a.getAttribute('href'));
    if (navLinks.length === 0) continue;
    checked += 1;
    for (const href of navLinks) assert.ok(!noindex.has(href), `${p}: the menus link the noindex page ${href}`);
    assert.ok(!navLinks.includes('/cong-trinh/'), `${p}: the menus link /cong-trinh/`);
    assert.equal(navLinks.includes('/blog/'), blogIndexable, `${p}: /blog/ is ${blogIndexable ? 'indexable but not' : 'noindex but'} linked`);
  }
  assert.ok(checked > 10, `only ${checked} pages with a header or footer`);
});

test('each policy page has its breadcrumb and a BreadcrumbList ending on its own URL', () => {
  const pages = builtPages();
  const policies = [...pages.keys()].filter((p) => /^\/chinh-sach-[a-z-]+\/$/.test(p));
  assert.ok(policies.length >= 2, `policy pages: ${policies}`);
  for (const p of policies) {
    const root = parse(pages.get(p));
    const title = root.querySelector('article[data-policy] h1')?.text.trim();
    assert.ok(title, `${p}: no policy title`);
    const crumbs = root.querySelectorAll('nav[aria-label="Breadcrumb"] li').map((li) => li.text.trim());
    assert.deepEqual(crumbs, ['Trang chủ', title], p);
    const lists = root.querySelectorAll('script[type="application/ld+json"]')
      .map((s) => JSON.parse(s.text))
      .filter((ld) => ld['@type'] === 'BreadcrumbList');
    assert.equal(lists.length, 1, `${p}: BreadcrumbList count`);
    const items = lists[0].itemListElement;
    assert.deepEqual(items.map((i) => [i.position, i.name, i.item]), [[1, 'Trang chủ', `${SITE}/`], [2, title, `${SITE}${p}`]], p);
  }
});
