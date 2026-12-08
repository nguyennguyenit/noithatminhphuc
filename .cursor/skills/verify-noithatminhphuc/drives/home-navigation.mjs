// Feature: home page and navigation (see features/home-navigation.md).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Checks } from '../lib/checks.mjs';
import { newContext, observe, capture, settle, lastDocStatus, jsConsoleErrors } from '../lib/browser.mjs';
import { collectLinks, isInternal, pathOf, resolvePath } from '../lib/links.mjs';
import { mapPool } from '../lib/pool.mjs';
import { BASE_URL, HOME_H1_TEXT, REPO_DIR, SITE_TITLE, writeJson } from '../lib/config.mjs';

export const FEATURE = 'home-navigation';
// Pages no menu (header utility bar, mobile menu, footer support links) may link while they are
// empty noindex placeholders (issue #75):
// - /cong-trinh/: never, until src/config/projects.ts lists real projects;
// - /blog/: only once a post is published (src/lib/blog/blog-in-menus.ts).
const NEVER_IN_MENUS = ['/cong-trinh/'];
const BLOG_PATH = '/blog/';

const repoImport = (rel) => import(pathToFileURL(path.join(REPO_DIR, rel)).href);
const menuKey = (href) => crawlKey(href.split(/[?#]/)[0]);
const linkLabel = (text) => text.replace('→', '').replace(/\s+/g, ' ').trim();

// The menu the site builds, from the same modules the Header and Footer use: the hub and the
// catalog categories in café menu order, then the secondary links (Blog only once published).
async function expectedMenu() {
  const { MENU_LINKS, headerSecondaryLinks } = await repoImport('src/lib/navigation.ts');
  const { publishesPost } = await repoImport('src/lib/blog/schema.ts');
  const { parsePost } = await repoImport('tests/helpers/blog-fixtures.mjs');
  const blogDir = path.join(REPO_DIR, 'src/content/blog');
  const blog = fs.readdirSync(blogDir)
    .filter((name) => name.endsWith('.md'))
    .some((name) => publishesPost(parsePost(fs.readFileSync(path.join(blogDir, name), 'utf8')).frontmatter));
  const links = [...MENU_LINKS, ...headerSecondaryLinks({ blog })];
  return {
    blog,
    labels: links.map((l) => l.label),
    forbiddenPaths: [...NEVER_IN_MENUS, ...(blog ? [] : [BLOG_PATH])].map(menuKey),
    forbiddenLabels: ['Công trình', ...(blog ? [] : ['Blog'])],
  };
}

// Menu links (header, mobile menu, footer) that lead to a page the menus must not link.
function forbiddenMenuLinks(links, menu) {
  return links
    .filter((l) => ['header', 'mobile-menu', 'footer'].includes(l.region))
    .filter((l) => menu.forbiddenPaths.includes(menuKey(pathOf(l.abs))) || menu.forbiddenLabels.includes(linkLabel(l.text)))
    .map((l) => `${l.region}:"${linkLabel(l.text)}" -> ${l.href}`);
}
const HOME_H1 = HOME_H1_TEXT;
// Crawl budget: at least the sitemap (38 pages) + 10; crawl-complete fails if it is ever hit
// with pages still queued.
const CRAWL_LIMIT = 60;
const CRAWL_DEPTH = 3;
// Pages visited (and links checked over HTTP) at once. `astro dev` compiles each page on its
// first request, so one-at-a-time spent most of the drive waiting on it.
const CONCURRENCY = 6;
const crawlKey = (p) => p.split('?')[0].replace(/(.)\/+$/, '$1');

const sameOriginErrors = (rec) => rec.httpErrors.filter((e) => isInternal(e.url));

export async function run({ browser, dir, netlog, request }) {
  const checks = new Checks(FEATURE);
  const rel = (f) => path.relative(dir, f);
  const expectedNav = await expectedMenu();
  const HEADER_NAV = expectedNav.labels;

  // ---- home-load / home-console / home-assets (desktop) -------------------
  const ctx = await newContext(browser, { netlog });
  const page = await ctx.newPage();
  const rec = observe(page, 'home-desktop');
  const resp = await page.goto(`${BASE_URL}/`);
  await settle(page);
  const shots = await capture(page, dir, '01-home-desktop');
  const title = await page.title();
  const h1 = (await page.locator('h1').first().innerText()).replace(/\s+/g, ' ').trim();
  checks.add({
    id: 'home-load', title: 'GET / renders the home page',
    pass: resp?.status() === 200 && title === SITE_TITLE && h1 === HOME_H1,
    expected: { status: 200, title: SITE_TITLE, h1: HOME_H1 },
    actual: { status: resp?.status(), title, h1 }, evidence: shots.map(rel),
  });
  checks.add({
    id: 'home-console', title: 'home page logs no console errors or uncaught exceptions',
    pass: jsConsoleErrors(rec).length === 0 && rec.pageErrors.length === 0,
    expected: 'no console.error, no pageerror',
    actual: { consoleErrors: jsConsoleErrors(rec), pageErrors: rec.pageErrors },
    evidence: ['console-home.json'],
  });
  const homeAsset404 = sameOriginErrors(rec);
  checks.add({
    id: 'home-assets', title: 'home page loads every same-origin asset (no 4xx/5xx)',
    pass: homeAsset404.length === 0, expected: 'no same-origin response >= 400',
    actual: homeAsset404.map((e) => `${e.status} ${pathOf(e.url)} (${e.resourceType})`),
    evidence: ['console-home.json', rel(shots[0])],
    repro: homeAsset404.length ? homeAsset404.map((e) => `curl -s -o /dev/null -w '%{http_code}' ${e.url}`).join(' ; ') : undefined,
  });
  writeJson(path.join(dir, 'console-home.json'), rec);
  const blocked = [...new Set(rec.failedRequests.filter((f) => f.blockedByPolicy).map((f) => f.url))];
  checks.add({
    id: 'home-third-party-requests', title: 'third-party requests the home page tried that the egress policy blocked',
    pass: blocked.length === 0, severity: 'observation', expected: 'none (or only known analytics)', actual: blocked,
    evidence: ['console-home.json', 'network.json'],
  });

  // ---- nav-links-http: every internal link a user can click on / ----------
  const homeLinks = await collectLinks(page);
  writeJson(path.join(dir, 'links-home.json'), homeLinks);
  const linkResults = new Map(); // path -> {result, sources}
  const noteLink = (p, src) => {
    if (!linkResults.has(p)) linkResults.set(p, { result: null, sources: [] });
    linkResults.get(p).sources.push(src);
  };
  for (const l of homeLinks) if (isInternal(l.abs)) noteLink(pathOf(l.abs.split('#')[0]), { page: '/', region: l.region, text: l.text });
  await mapPool([...linkResults], CONCURRENCY, async ([p, entry]) => { entry.result = await resolvePath(request, p); });
  for (const [p, { result, sources }] of linkResults) {
    checks.add({
      id: `link:${p}`, title: `internal link ${p} on the home page resolves to a real page`,
      pass: result.ok, expected: '200 at a non-/404 URL',
      actual: result.chain.map((c) => `${c.status} ${c.url}`).join(' -> '),
      evidence: ['links-home.json', 'link-checks.json'],
      repro: result.ok ? undefined : `curl -s -o /dev/null -w '%{http_code} %{redirect_url}\\n' ${BASE_URL}${p}  # linked from: ${[...new Set(sources.map((s) => `${s.region}:"${s.text}"`))].join(', ')}`,
    });
  }
  const forbiddenOnHome = forbiddenMenuLinks(homeLinks, expectedNav);
  checks.add({
    id: 'menu-no-empty-noindex-links', title: 'header, mobile menu and footer on / do not link the empty noindex pages (/cong-trinh/; /blog/ before its first published post)',
    pass: forbiddenOnHome.length === 0,
    expected: { forbiddenPaths: expectedNav.forbiddenPaths, forbiddenLabels: expectedNav.forbiddenLabels, found: 0 },
    actual: { blogPublished: expectedNav.blog, found: forbiddenOnHome }, evidence: ['links-home.json'],
  });
  const external = homeLinks.filter((l) => !isInternal(l.abs) && /^https?:/.test(l.abs));
  checks.add({
    id: 'external-links-not-followed', title: 'external links inventoried only (never requested)',
    pass: true, severity: 'observation', expected: 'listed', actual: external.map((l) => l.abs), evidence: ['links-home.json'],
  });

  // ---- nav-header-click: click each desktop header item like a user --------
  for (const label of HEADER_NAV) {
    await page.goto(`${BASE_URL}/`);
    await settle(page);
    const before = rec.documents.length;
    await page.locator('header nav').getByRole('link', { name: label, exact: true }).first().click();
    await settle(page);
    const status = rec.documents.length > before ? lastDocStatus(rec) : null;
    const landed = new URL(page.url()).pathname;
    const heading = await page.locator('h1').first().innerText({ timeout: 3000 }).catch(() => '(no h1)');
    const slug = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/\s+/g, '-');
    const s = await capture(page, dir, `02-header-click-${slug}`);
    checks.add({
      id: `header-click:${label}`, title: `clicking header "${label}" lands on a working page`,
      pass: status === 200 && landed !== '/404', expected: 'document 200, not /404',
      actual: { status, landed, h1: heading.replace(/\s+/g, ' ').trim() }, evidence: s.map(rel),
      repro: `User path: open ${BASE_URL}/ (desktop width >= 1024px), click header link "${label}"`,
    });
  }

  // Quote dialog: the header "Nhận báo giá" button opens the shared quote form.
  await page.goto(`${BASE_URL}/`);
  await settle(page);
  await page.locator('header').getByRole('button', { name: 'Nhận báo giá', exact: true }).first().click();
  const dialog = page.locator('dialog#quote-dialog');
  await dialog.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  const dialogShots = await capture(page, dir, '03-header-quote-dialog');
  const dialogOpen = await dialog.isVisible();
  const dialogFields = dialogOpen
    ? await Promise.all(['Họ và tên', 'Số điện thoại / Zalo', 'Số lượng', 'Khu vực', 'Ghi chú'].map((l) => dialog.getByLabel(l, { exact: true }).isVisible()))
    : [];
  checks.add({
    id: 'header-quote-dialog', title: 'header "Nhận báo giá" opens the quote dialog with its five fields',
    pass: dialogOpen && dialogFields.length === 5 && dialogFields.every(Boolean),
    expected: 'dialog#quote-dialog visible with Họ và tên, Số điện thoại / Zalo, Số lượng, Khu vực, Ghi chú',
    actual: { visible: dialogOpen, fieldsVisible: dialogFields }, evidence: dialogShots.map(rel),
    repro: `User path: ${BASE_URL}/ -> click header "Nhận báo giá"`,
  });

  // Logo returns home.
  await page.goto(`${BASE_URL}/lien-he/`);
  await settle(page);
  await page.locator('header').getByRole('link', { name: /Nội Thất Minh Phúc|Minh Phúc/ }).first().click();
  await settle(page);
  checks.add({ id: 'logo-home', title: 'header logo returns to /', pass: new URL(page.url()).pathname === '/', expected: '/', actual: new URL(page.url()).pathname, evidence: [] });

  // ---- hero CTAs -----------------------------------------------------------
  for (const [name, want, h1Re] of [['Xem mẫu bàn ghế', '/san-pham/', /Bàn ghế cafe/]]) {
    await page.goto(`${BASE_URL}/`);
    await settle(page);
    const before = rec.documents.length;
    await page.getByRole('link', { name, exact: true }).first().click();
    await settle(page);
    const status = rec.documents.length > before ? lastDocStatus(rec) : null;
    const heading = (await page.locator('h1').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    const s = await capture(page, dir, `05-hero-cta-${want.replace(/\//g, '')}`);
    checks.add({
      id: `hero-cta:${name}`, title: `hero CTA "${name}" opens ${want}`,
      pass: status === 200 && new URL(page.url()).pathname === want && h1Re.test(heading),
      expected: { status: 200, path: want, h1: h1Re.source }, actual: { status, path: new URL(page.url()).pathname, h1: heading }, evidence: s.map(rel),
    });
  }
  // Hero "Nhận báo giá cho quán" opens the quote dialog (no navigation).
  await page.goto(`${BASE_URL}/`);
  await settle(page);
  await page.locator('main').getByRole('button', { name: 'Nhận báo giá cho quán', exact: true }).first().click();
  await page.locator('dialog#quote-dialog').waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  const heroQuoteVisible = await page.locator('dialog#quote-dialog').isVisible();
  const heroQuoteShots = await capture(page, dir, '05-hero-quote-dialog');
  checks.add({
    id: 'hero-cta:Nhận báo giá cho quán', title: 'hero "Nhận báo giá cho quán" opens the quote dialog',
    pass: heroQuoteVisible, expected: 'dialog#quote-dialog visible', actual: { visible: heroQuoteVisible }, evidence: heroQuoteShots.map(rel),
  });
  await ctx.close();

  // ---- nav-mobile-menu (390x844) ------------------------------------------
  const mctx = await newContext(browser, { netlog, viewport: { width: 390, height: 844 }, isMobile: true });
  const mpage = await mctx.newPage();
  const mrec = observe(mpage, 'home-mobile');
  await mpage.goto(`${BASE_URL}/`);
  await settle(mpage);
  // Scoped to <header>: the Astro dev toolbar also exposes a button named "Menu".
  const menuBtn = mpage.locator('header').getByRole('button', { name: 'Menu' });
  await menuBtn.click();
  const menu = mpage.locator('#mobile-menu');
  await menu.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  const mOpen = await menu.isVisible();
  const mShots = await capture(mpage, dir, '06-mobile-menu-open');
  const mLinks = mOpen ? (await menu.getByRole('link').allInnerTexts()).map((t) => t.replace('→', '').trim()) : [];
  const mForbidden = mLinks.filter((l) => expectedNav.forbiddenLabels.includes(l));
  checks.add({ id: 'mobile-menu-opens', title: 'mobile "Menu" button opens the menu with the nav links, without the empty noindex pages', pass: mOpen && HEADER_NAV.every((l) => mLinks.includes(l)) && mForbidden.length === 0, expected: { links: HEADER_NAV, absent: expectedNav.forbiddenLabels }, actual: { visible: mOpen, links: mLinks, forbidden: mForbidden }, evidence: mShots.map(rel) });
  if (mOpen) {
    const before = mrec.documents.length;
    await menu.getByRole('link', { name: 'Liên hệ', exact: true }).click();
    await settle(mpage);
    const status = mrec.documents.length > before ? lastDocStatus(mrec) : null;
    const s = await capture(mpage, dir, '07-mobile-menu-lien-he');
    checks.add({ id: 'mobile-menu-navigates', title: 'mobile menu "Liên hệ" opens /lien-he', pass: status === 200 && new URL(mpage.url()).pathname === '/lien-he/', expected: '200 /lien-he/', actual: { status, path: new URL(mpage.url()).pathname }, evidence: s.map(rel) });
  } else {
    checks.add({ id: 'mobile-menu-navigates', title: 'mobile menu "Liên hệ" opens /lien-he', pass: false, severity: 'precondition', expected: 'mobile menu open', actual: 'menu did not open', evidence: mShots.map(rel) });
  }
  writeJson(path.join(dir, 'console-mobile.json'), mrec);
  await mctx.close();

  // ---- nav-crawl: visit every reachable internal page (depth 3) -----------
  const cctx = await newContext(browser, { netlog });
  const crawl = [];
  // "/" itself is already covered by home-load/home-assets above. Pages are visited once per
  // path: /x, /x/ and /x?query are the same page (29 product pages link /lien-he/?san-pham=...).
  const seen = new Set(['/']);
  let queue = [];
  for (const [p, v] of linkResults) {
    if (v.result.ok && !seen.has(crawlKey(p))) {
      seen.add(crawlKey(p));
      queue.push({ p, depth: 1 });
    }
  }
  // Breadth-first, one depth level at a time: the pages of a level are visited CONCURRENCY at a
  // time, then their links are processed in queue order, so the pages visited, the link sources
  // and the queue order are the same as a one-page-at-a-time crawl.
  while (queue.length && crawl.length < CRAWL_LIMIT) {
    const level = queue.slice(0, CRAWL_LIMIT - crawl.length);
    queue = queue.slice(level.length);
    const visits = await mapPool(level, CONCURRENCY, async ({ p }) => {
      const cpage = await cctx.newPage();
      const crec = observe(cpage, p);
      await cpage.goto(`${BASE_URL}${p}`).catch((e) => crec.pageErrors.push({ message: `goto: ${e.message}` }));
      await settle(cpage);
      const links = await collectLinks(cpage).catch(() => []);
      const record = { path: p, status: lastDocStatus(crec), consoleErrors: jsConsoleErrors(crec), pageErrors: crec.pageErrors, assetErrors: sameOriginErrors(crec), linkCount: links.length };
      await cpage.close();
      return { links: links.filter((l) => isInternal(l.abs)), record };
    });
    // Note every source first; links seen for the first time are then checked over HTTP together.
    const fresh = [];
    visits.forEach(({ links }, i) => {
      for (const l of links) {
        const lp = pathOf(l.abs.split('#')[0]);
        if (!linkResults.has(lp)) fresh.push(lp);
        noteLink(lp, { page: level[i].p, region: l.region, text: l.text });
      }
    });
    await mapPool(fresh, CONCURRENCY, async (lp) => { linkResults.get(lp).result = await resolvePath(request, lp); });
    visits.forEach(({ links, record }, i) => {
      crawl.push(record);
      for (const l of links) {
        const lp = pathOf(l.abs.split('#')[0]);
        const key = crawlKey(lp);
        if (!seen.has(key) && level[i].depth < CRAWL_DEPTH && linkResults.get(lp).result.ok) {
          seen.add(key);
          queue.push({ p: lp, depth: level[i].depth + 1 });
        }
      }
    });
  }
  await cctx.close();
  writeJson(path.join(dir, 'crawl.json'), crawl);
  // Crawl coverage: every catalog page, the hub, every category (CATEGORY_ORDER, empty ones
  // included) and the menu pages were visited and nothing was left in the queue (the old
  // 40-page cap silently dropped pages).
  let expectedPages = [];
  let catalogCli = 'ok';
  try {
    const products = execFileSync(process.execPath, ['scripts/catalog.mjs', 'urls'], { cwd: REPO_DIR, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
    const { CATEGORY_ORDER } = await import(pathToFileURL(path.join(REPO_DIR, 'src/lib/catalog/taxonomy.ts')).href);
    const categories = CATEGORY_ORDER.map((c) => `/san-pham/${c}`);
    // /blog/ is a menu page only once a post is published; before that no menu links it.
    expectedPages = [...products, ...categories, '/san-pham', '/bo-suu-tap', '/lien-he', ...(expectedNav.blog ? [BLOG_PATH] : [])].map(crawlKey);
  } catch (e) {
    catalogCli = `scripts/catalog.mjs urls failed: ${e.message.split('\n')[0]}`;
  }
  const crawled = new Set(crawl.map((c) => crawlKey(c.path)));
  const missing = expectedPages.filter((p) => !crawled.has(p));
  checks.add({
    id: 'crawl-complete', title: 'the crawl reached every catalog and menu page and stopped with an empty queue',
    pass: catalogCli === 'ok' && expectedPages.length > 0 && missing.length === 0 && queue.length === 0,
    expected: { pages: expectedPages.length, missing: 0, queueLeft: 0 },
    actual: { catalogCli, expectedPages: expectedPages.length, crawled: crawled.size, missing, queueLeft: queue.length, limit: CRAWL_LIMIT },
    evidence: ['crawl.json'],
  });
  for (const c of crawl) {
    const problems = { consoleErrors: c.consoleErrors, pageErrors: c.pageErrors, assetErrors: c.assetErrors.map((e) => `${e.status} ${pathOf(e.url)}`) };
    checks.add({
      id: `crawl:${c.path}`, title: `crawled page ${c.path} renders without console errors or broken same-origin assets`,
      pass: c.status === 200 && !c.consoleErrors.length && !c.pageErrors.length && !c.assetErrors.length,
      expected: 'status 200, no console errors, no same-origin 4xx assets', actual: { status: c.status, ...problems }, evidence: ['crawl.json'],
    });
  }
  // Links discovered only during the crawl (not on /).
  for (const [p, { result, sources }] of linkResults) {
    if (sources.some((s) => s.page === '/')) continue;
    checks.add({
      id: `link:${p}`, title: `internal link ${p} (found while crawling) resolves to a real page`,
      pass: result.ok, expected: '200 at a non-/404 URL', actual: result.chain.map((c) => `${c.status} ${c.url}`).join(' -> '),
      evidence: ['link-checks.json', 'crawl.json'],
      repro: result.ok ? undefined : `curl -s -o /dev/null -w '%{http_code} %{redirect_url}\\n' ${BASE_URL}${p}  # linked from: ${[...new Set(sources.map((s) => `${s.page} ${s.region}:"${s.text}"`))].join(', ')}`,
    });
  }
  writeJson(path.join(dir, 'link-checks.json'), Object.fromEntries(linkResults));

  // ---- prod-redirects: where public/_redirects sends users in production ---
  // The dev server does not apply public/_redirects, so resolve each destination directly. A
  // placeholder destination (/san-pham/:category/) is resolved for one crawled page the rule
  // serves. A file destination (/sitemap-index.xml) exists only in the build output, which
  // tests/dist/dist-catalog.test.mjs checks; the dev server has no such file.
  const { locationFor, parseRedirects, redirectFor } = await import(pathToFileURL(path.join(REPO_DIR, 'tests/helpers/cloudflare-rules.mjs')).href);
  const redirects = parseRedirects();
  const crawledPaths = crawl.map((c) => c.path.split('?')[0]).filter((p) => p.length > 1 && p.endsWith('/'));
  for (const r of redirects) {
    if (/\.[A-Za-z0-9]+$/.test(r.destination)) {
      r.resolved = 'build output file: checked by tests/dist/dist-catalog.test.mjs';
      continue;
    }
    let target = r.destination;
    if (/:[A-Za-z]/.test(target)) {
      const sample = crawledPaths.find((p) => redirectFor(p.slice(0, -1), redirects) === r);
      target = sample ? locationFor(sample.slice(0, -1), redirects) : null;
    }
    const res = target ? await resolvePath(request, target) : { ok: false, chain: [] };
    checks.add({
      id: `prod-redirect:${r.source}`, title: `production redirect ${r.source} -> ${r.destination} lands on a real page`,
      pass: res.ok, expected: `${target ?? 'a crawled page this rule serves'} renders 200`, actual: res.chain.map((c) => `${c.status} ${c.url}`).join(' -> ') || 'no crawled page uses this rule',
      evidence: ['prod-redirects.json'],
      repro: res.ok ? undefined : `public/_redirects line ${r.line}: ${r.source} -> ${r.destination}; curl -s -o /dev/null -w '%{http_code} %{redirect_url}\\n' ${BASE_URL}${target ?? r.destination}`,
    });
    r.resolved = res;
  }
  writeJson(path.join(dir, 'prod-redirects.json'), redirects);

  return checks;
}
