// Feature: product catalog (see features/product-catalog.md).
// Drives /san-pham -> category link (sidebar "Danh mục") -> product card -> product detail -> contact CTA,
// plus the featured-product cards on the home page.
import path from 'node:path';
import { Checks } from '../lib/checks.mjs';
import { newContext, observe, capture, settle, lastDocStatus, jsConsoleErrors } from '../lib/browser.mjs';
import { BASE_URL, writeJson } from '../lib/config.mjs';

export const FEATURE = 'product-catalog';

// Demo products hardcoded in src/components/home/FeaturedProductsSection.astro and
// src/pages/san-pham/[category].astro; shown when Sanity returns nothing.
const FALLBACK_NAMES = ['Ghế Eames Classic', 'Bàn Coffee Oak', 'Tủ TV Nordic', 'Giường ngủ Walnut'];

export async function run({ browser, dir, netlog }) {
  const checks = new Checks(FEATURE);
  const rel = (f) => path.relative(dir, f);
  const ctx = await newContext(browser, { netlog });
  const page = await ctx.newPage();
  const rec = observe(page, 'catalog');
  const pathNow = () => new URL(page.url()).pathname;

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
    id: 'catalog-index', title: '/san-pham lists categories and products from the CMS',
    pass: resp?.status() === 200 && tabHrefs.length > 0 && cards.length > 0,
    expected: '200, >=1 category link, >=1 product card', actual: { status: resp?.status(), categoryLinks: tabHrefs.length, productCards: cards.length },
    evidence: [...idxShots.map(rel), 'catalog-index.json'], severity: 'precondition',
  });

  // ---- catalog-category ----------------------------------------------------
  if (tabHrefs.length) {
    const t = tabHrefs[0];
    const r = await clickAndRecord(main.locator(`aside[aria-label="Danh mục"] a[href="${t.href}"]`));
    const h1 = (await page.locator('h1').first().innerText().catch(() => '')).trim();
    const count = await page.locator('[data-product-count]').innerText().catch(() => null);
    const names = await page.locator('#product-grid h3').allInnerTexts().catch(() => []);
    const s = await capture(page, dir, '02-category-page');
    checks.add({
      id: 'catalog-category', title: `category link "${t.text}" opens its category page`,
      pass: r.status === 200 && r.path === t.href && h1 === t.text,
      expected: { status: 200, path: t.href, h1: t.text }, actual: { ...r, h1, productCount: count, names }, evidence: s.map(rel),
    });
    checks.add({
      id: 'catalog-category-real-products', title: 'category page shows CMS products, not the hardcoded demo fallback',
      pass: !names.some((n) => FALLBACK_NAMES.includes(n.trim())), severity: 'observation',
      expected: 'no demo product names', actual: names, evidence: s.map(rel),
    });

    // ---- catalog-product-from-category ------------------------------------
    // Planned categories may still be empty; use the first category page that lists a product.
    let withProducts = (await page.locator('#product-grid a').count()) ? t : null;
    for (const other of tabHrefs.slice(1)) {
      if (withProducts) break;
      await page.goto(`${BASE_URL}${other.href}`);
      await settle(page);
      if (await page.locator('#product-grid a').count()) withProducts = other;
    }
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
        checks.add({ id: 'catalog-product-contact-cta', title: 'product detail "Liên hệ" CTA opens /lien-he', pass: r3.status === 200 && r3.path === '/lien-he', expected: '200 /lien-he', actual: r3, evidence: s3.map(rel) });
      } else {
        checks.add({ id: 'catalog-product-contact-cta', title: 'product detail has a "Liên hệ" CTA', pass: false, expected: 'link named /Liên hệ/ in main', actual: 'not found', evidence: s.map(rel) });
      }
    }
  }

  // ---- home featured products ---------------------------------------------
  await page.goto(`${BASE_URL}/`);
  await settle(page);
  const featured = page.locator('section', { has: page.getByRole('heading', { name: 'Mẫu bán chạy' }) });
  const fCards = await featured.locator('[data-product-card] > a[href^="/san-pham/"]').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), text: a.innerText.replace(/\s+/g, ' ').trim() })));
  writeJson(path.join(dir, 'home-featured.json'), fCards);
  if (fCards.length) {
    await featured.scrollIntoViewIfNeeded();
    const r = await clickAndRecord(featured.locator(`a[href="${fCards[0].href}"]`).first());
    const s = await capture(page, dir, '06-home-featured-product-click');
    checks.add({
      id: 'home-featured-product', title: 'clicking a featured product on the home page opens its detail page',
      pass: r.status === 200 && r.path !== '/404', expected: `product detail for ${fCards[0].href}`, actual: r, evidence: [...s.map(rel), 'home-featured.json'],
      repro: `User path: ${BASE_URL}/ -> section "Mẫu bán chạy" -> click "${fCards[0].text.slice(0, 40)}" (${fCards[0].href})`,
    });
  }
  writeJson(path.join(dir, 'console-catalog.json'), rec);
  const cErr = jsConsoleErrors(rec);
  checks.add({ id: 'catalog-console', title: 'catalog journey logs no console errors or uncaught exceptions', pass: !cErr.length && !rec.pageErrors.length, expected: 'none', actual: { cErr, pageErrors: rec.pageErrors }, evidence: ['console-catalog.json'] });
  await ctx.close();
  return checks;
}
