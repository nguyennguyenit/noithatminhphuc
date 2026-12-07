// Feature: product catalog (see features/product-catalog.md).
// Drives /san-pham -> category link (sidebar "Danh mục") -> product card -> product detail ->
// contact CTA, plus the featured-product cards on the home page, then checks the whole catalog:
// the product links on the category pages, supplier codes on every catalog page, and that the
// verification instance never called POS.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Checks } from '../lib/checks.mjs';
import { newContext, observe, capture, settle, lastDocStatus, jsConsoleErrors } from '../lib/browser.mjs';
import { BASE_URL, MOCK_URL, POS_MOCK_PATH, REPO_DIR, writeJson } from '../lib/config.mjs';

export const FEATURE = 'product-catalog';

// Supplier tokens and the POS copy prefix must never reach a page (normalized names only).
const SUPPLIER_CODES = /\b(BQ|BTD|HL|PAK)\b|Sao chép|caming/i;

const visibleText = (html) => html
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ');

function catalogUrls() {
  const out = execFileSync(process.execPath, ['scripts/catalog.mjs', 'urls'], { cwd: REPO_DIR, encoding: 'utf8' });
  return out.trim().split('\n').filter(Boolean);
}

export async function run({ browser, dir, netlog, request }) {
  const checks = new Checks(FEATURE);
  const rel = (f) => path.relative(dir, f);
  const ctx = await newContext(browser, { netlog });
  const page = await ctx.newPage();
  const rec = observe(page, 'catalog');
  const pathNow = () => new URL(page.url()).pathname;
  // A journey step whose element is missing is recorded as a failed precondition, never skipped.
  const missing = (id, title, expected, evidence) => checks.add({ id, title, pass: false, severity: 'precondition', expected, actual: 'not found', evidence });

  async function clickAndRecord(locator) {
    const before = rec.documents.length;
    await locator.click();
    await settle(page);
    return { status: rec.documents.length > before ? lastDocStatus(rec) : null, path: pathNow(), docs: rec.documents.slice(before) };
  }

  // ---- catalog-index -------------------------------------------------------
  const resp = await page.goto(`${BASE_URL}/san-pham`);
  await settle(page);
  const idxShots = await capture(page, dir, '01-san-pham-index');
  const main = page.locator('main');
  // Category links: the sidebar "Danh mục" list minus the current page; cards: product card links.
  const tabHrefs = await main.locator('aside[aria-label="Danh mục"] a[href^="/san-pham/"]:not([aria-current])').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), text: a.innerText.trim() })));
  const cards = await main.locator('#product-grid [data-product-card] > a[href^="/san-pham/"]').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), text: a.innerText.replace(/\s+/g, ' ').trim() })));
  writeJson(path.join(dir, 'catalog-index.json'), { tabs: tabHrefs, cards });
  checks.add({
    id: 'catalog-index', title: '/san-pham lists categories and products from the catalog',
    pass: resp?.status() === 200 && tabHrefs.length > 0 && cards.length > 0,
    expected: '200, >=1 category link, >=1 product card', actual: { status: resp?.status(), categoryLinks: tabHrefs.length, productCards: cards.length },
    evidence: [...idxShots.map(rel), 'catalog-index.json'], severity: 'precondition',
  });

  // ---- catalog-category ----------------------------------------------------
  // Checked on the first sidebar category that the model map gives at least one model, so the
  // grid checks never pass on an empty page; none at all while /san-pham lists products fails.
  const { MODEL_MAP } = await import(pathToFileURL(path.join(REPO_DIR, 'src/lib/catalog/model-map.ts')).href);
  const { categoryHeading } = await import(pathToFileURL(path.join(REPO_DIR, 'src/lib/seo/titles.ts')).href);
  const categoryOf = (href) => href.split('/')[2];
  const firstWithModels = tabHrefs.find((tab) => MODEL_MAP.some((m) => m.category === categoryOf(tab.href)));
  if (firstWithModels) {
    const t = firstWithModels;
    const r = await clickAndRecord(main.locator(`aside[aria-label="Danh mục"] a[href="${t.href}"]`));
    const h1 = (await page.locator('h1').first().innerText().catch(() => '')).trim();
    const count = await page.locator('[data-product-count]').innerText().catch(() => null);
    const names = await page.locator('#product-grid h3').allInnerTexts().catch(() => []);
    const s = await capture(page, dir, '02-category-page');
    const expectedH1 = categoryHeading(categoryOf(t.href));
    checks.add({
      id: 'catalog-category', title: `category link "${t.text}" opens its category page`,
      pass: r.status === 200 && r.path === t.href && h1 === expectedH1,
      expected: { status: 200, path: t.href, h1: expectedH1 }, actual: { ...r, h1, productCount: count, names }, evidence: s.map(rel),
    });
    // The category page shows exactly the models the pinned map puts in that category.
    const category = categoryOf(t.href);
    const want = MODEL_MAP.filter((m) => m.category === category).map((m) => m.title).sort();
    const got = names.map((n) => n.trim()).sort();
    checks.add({
      id: 'catalog-category-real-products', title: 'category page shows exactly the catalog models of that category',
      pass: want.length > 0 && JSON.stringify(got) === JSON.stringify(want) && count?.trim() === String(want.length),
      expected: { names: want, productCount: want.length }, actual: { names: got, productCount: count }, evidence: s.map(rel),
    });

    // ---- catalog-product-from-category ------------------------------------
    const withProducts = (await page.locator('#product-grid a').count()) ? t : null;
    const firstCard = page.locator('#product-grid a').first();
    if (withProducts && (await firstCard.count())) {
      const href = await firstCard.getAttribute('href');
      const r2 = await clickAndRecord(firstCard);
      const h1p = (await page.locator('h1').first().innerText().catch(() => '')).trim();
      const s2 = await capture(page, dir, '03-product-from-category');
      checks.add({
        id: 'catalog-product-from-category', title: 'first product card on the category page opens a product detail page',
        pass: r2.status === 200 && r2.path !== '/404' && Boolean(h1p), expected: `200 at ${href}`, actual: { href, ...r2, h1: h1p }, evidence: s2.map(rel),
        repro: `User path: ${BASE_URL}/san-pham -> "${withProducts.text}" -> click first product card (${href})`,
      });
    } else {
      missing('catalog-product-from-category', 'first product card on the category page opens a product detail page', '#product-grid a on the category page', s.map(rel));
    }
  } else {
    for (const id of ['catalog-category', 'catalog-category-real-products', 'catalog-product-from-category']) {
      missing(id, 'a sidebar category with models on /san-pham', 'main aside[aria-label="Danh mục"] a[href^="/san-pham/<category with models>/"]', idxShots.map(rel));
    }
  }

  // ---- catalog-product-detail (from /san-pham grid) -----------------------
  if (cards.length) {
    await page.goto(`${BASE_URL}/san-pham`);
    await settle(page);
    const c = cards[0];
    const r = await clickAndRecord(main.locator(`#product-grid [data-product-card] > a[href="${c.href}"]`).first());
    const h1 = (await page.locator('h1').first().innerText().catch(() => '')).trim();
    const s = await capture(page, dir, '04-product-detail');
    checks.add({
      id: 'catalog-product-detail', title: 'product card on /san-pham opens the product detail page',
      pass: r.status === 200 && r.path === c.href && Boolean(h1), expected: { status: 200, path: c.href }, actual: { ...r, h1 }, evidence: s.map(rel),
      repro: `User path: ${BASE_URL}/san-pham -> click product card "${c.text.slice(0, 60)}"`,
    });
    if (r.status === 200 && r.path !== '/404') {
      const cta = page.locator('main').getByRole('link', { name: /Liên hệ/ }).first();
      if (await cta.count()) {
        const r3 = await clickAndRecord(cta);
        const s3 = await capture(page, dir, '05-product-contact-cta');
        checks.add({ id: 'catalog-product-contact-cta', title: 'product detail "Liên hệ" CTA opens /lien-he', pass: r3.status === 200 && r3.path === '/lien-he/', expected: '200 /lien-he/', actual: r3, evidence: s3.map(rel) });
      } else {
        checks.add({ id: 'catalog-product-contact-cta', title: 'product detail has a "Liên hệ" CTA', pass: false, expected: 'link named /Liên hệ/ in main', actual: 'not found', evidence: s.map(rel) });
      }
    } else {
      missing('catalog-product-contact-cta', 'product detail "Liên hệ" CTA opens /lien-he', 'a product detail page to start from', s.map(rel));
    }
  } else {
    missing('catalog-product-detail', 'product card on /san-pham opens the product detail page', 'div.grid > a[href^="/san-pham/"] on /san-pham', idxShots.map(rel));
    missing('catalog-product-contact-cta', 'product detail "Liên hệ" CTA opens /lien-he', 'a product detail page to start from', idxShots.map(rel));
  }

  // ---- home featured products ---------------------------------------------
  await page.goto(`${BASE_URL}/`);
  await settle(page);
  const featured = page.locator('section', { has: page.getByRole('heading', { name: 'Mẫu bàn ghế cafe' }) });
  const fCards = await featured.locator('[data-product-card] > a[href^="/san-pham/"]').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), text: a.innerText.replace(/\s+/g, ' ').trim() })));
  writeJson(path.join(dir, 'home-featured.json'), fCards);
  if (fCards.length) {
    await featured.scrollIntoViewIfNeeded();
    const r = await clickAndRecord(featured.locator(`a[href="${fCards[0].href}"]`).first());
    const s = await capture(page, dir, '06-home-featured-product-click');
    checks.add({
      id: 'home-featured-product', title: 'clicking a featured product on the home page opens its detail page',
      pass: r.status === 200 && r.path !== '/404', expected: `product detail for ${fCards[0].href}`, actual: r, evidence: [...s.map(rel), 'home-featured.json'],
      repro: `User path: ${BASE_URL}/ -> section "Mẫu bàn ghế cafe" -> click "${fCards[0].text.slice(0, 40)}" (${fCards[0].href})`,
    });
  } else {
    missing('home-featured-product', 'clicking a featured product on the home page opens its detail page', 'section "Mẫu bàn ghế cafe" with product links', ['home-featured.json']);
  }

  // ---- catalog-url-set: category pages link exactly the catalog's product URLs ----
  let expectedUrls = [];
  let cliError = null;
  try {
    expectedUrls = catalogUrls();
  } catch (e) {
    cliError = e.message.split('\n')[0];
  }
  const linked = [];
  for (const t of tabHrefs) {
    await page.goto(`${BASE_URL}${t.href}`);
    await settle(page);
    linked.push(...await page.locator('#product-grid a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))));
  }
  const want = [...new Set(expectedUrls)].sort();
  const got = [...new Set(linked)].sort();
  writeJson(path.join(dir, 'catalog-url-set.json'), { expected: want, linked: got });
  checks.add({
    id: 'catalog-url-set', title: 'the category pages link exactly the product URLs of the catalog (scripts/catalog.mjs urls)',
    pass: !cliError && want.length > 0 && JSON.stringify(want) === JSON.stringify(got),
    expected: { expectedCount: want.length, source: 'node scripts/catalog.mjs urls' },
    actual: { cliError, categoryPages: tabHrefs.length, expectedCount: want.length, actualCount: got.length, missing: want.filter((u) => !got.includes(u)), extra: got.filter((u) => !want.includes(u)) },
    evidence: ['catalog-url-set.json'],
  });

  // ---- catalog-no-supplier-codes: no supplier token on any catalog page ----
  const selfTest = SUPPLIER_CODES.test('Sao chép BQ-GCF020') && !SUPPLIER_CODES.test('Ghế Camping 155.000 đ');
  const categoryPages = [...new Set(want.map((u) => u.split('/').slice(0, 3).join('/') + '/'))];
  const scanned = [];
  const hits = [];
  for (const p of ['/', '/san-pham', ...categoryPages, ...want]) {
    const res = await request.get(`${BASE_URL}${p}`, { failOnStatusCode: false, timeout: 60000 });
    const text = visibleText(await res.text());
    scanned.push({ path: p, status: res.status() });
    const m = text.match(SUPPLIER_CODES);
    if (m || res.status() !== 200) hits.push({ path: p, status: res.status(), match: m?.[0] ?? null });
  }
  writeJson(path.join(dir, 'catalog-supplier-scan.json'), { selfTest, scanned, hits });
  checks.add({
    id: 'catalog-no-supplier-codes', title: 'no catalog page shows a supplier code, the "Sao chép" prefix or "caming"',
    pass: selfTest && hits.length === 0 && scanned.length >= 35,
    expected: { pagesScanned: '>= 35 (/, hub, the categories with products, 29 products)', hits: 0, selfTest: true },
    actual: { pagesScanned: scanned.length, hits, selfTest }, evidence: ['catalog-supplier-scan.json'],
  });

  // ---- no-pos-egress: the instance never called POS (its base URL is the mock) ----
  const mockRequests = await (await request.get(`${MOCK_URL}/__requests`, { timeout: 10000 })).json();
  const posCalls = mockRequests.filter((r) => String(r.path).startsWith(POS_MOCK_PATH));
  writeJson(path.join(dir, 'pos-egress.json'), { mockRequests: mockRequests.length, posCalls });
  checks.add({
    id: 'no-pos-egress', title: 'the site never requested POS during the run (catalog pinned to the snapshot)',
    pass: Array.isArray(mockRequests) && posCalls.length === 0, expected: `0 requests under ${POS_MOCK_PATH} on the mock`,
    actual: { posCalls: posCalls.length }, evidence: ['pos-egress.json'],
  });

  writeJson(path.join(dir, 'console-catalog.json'), rec);
  const cErr = jsConsoleErrors(rec);
  checks.add({ id: 'catalog-console', title: 'catalog journey logs no console errors or uncaught exceptions', pass: !cErr.length && !rec.pageErrors.length, expected: 'none', actual: { cErr, pageErrors: rec.pageErrors }, evidence: ['console-catalog.json'] });
  await ctx.close();
  return checks;
}
