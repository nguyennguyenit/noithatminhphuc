// Feature: policy pages (see features/policy-pages.md).
// From the home page footer, open each policy page by its link, then check the page against
// src/data/shop-policy.json: status 200, h1 = page title, the article's <li> = the page's claims in
// order, nothing else in the article. Each route is also opened directly (full-page screenshot).
// Then every claim shown anywhere on /, the policy pages and /lien-he/ ([data-claim]: header, footer,
// service band, FAQ, hour lines) must be exactly claimText(id), with the page's required claims present
// (tests/helpers/claim-surfaces.mjs, the same check tests/dist/claims-everywhere.test.mjs runs on the build).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Checks } from '../lib/checks.mjs';
import { newContext, observe, capture, settle, lastDocStatus, jsConsoleErrors } from '../lib/browser.mjs';
import { BASE_URL, REPO_DIR, writeJson } from '../lib/config.mjs';

export const FEATURE = 'policy-pages';

export async function run({ browser, dir, netlog }) {
  const checks = new Checks(FEATURE);
  const rel = (f) => path.relative(dir, f);
  const { claimText, policyHref, policyPage, policyTopics } = await import(pathToFileURL(path.join(REPO_DIR, 'src/lib/shop-policy/shop-policy.ts')).href);
  const { claimSurfaceReport, requiredClaims } = await import(pathToFileURL(path.join(REPO_DIR, 'tests/helpers/claim-surfaces.mjs')).href);
  const claimIds = Object.keys(JSON.parse(readFileSync(path.join(REPO_DIR, 'src/data/shop-policy.json'), 'utf8')).claims);
  const claims = Object.fromEntries(claimIds.map((id) => [id, claimText(id)]));
  const ctx = await newContext(browser, { netlog });
  const page = await ctx.newPage();
  const rec = observe(page, 'policy');

  // What the article shows: h1, each <li> (text and data-claim), and any other text in it.
  const readArticle = (topic) => page.evaluate((t) => {
    const article = document.querySelector(`article[data-policy="${t}"]`);
    if (!article) return null;
    const clean = (s) => s.replace(/\s+/g, ' ').trim();
    const copy = article.cloneNode(true);
    copy.querySelectorAll('h1, li').forEach((el) => el.remove());
    return {
      h1: clean(article.querySelector('h1')?.textContent ?? ''),
      items: [...article.querySelectorAll('li')].map((li) => ({ id: li.getAttribute('data-claim'), text: clean(li.textContent) })),
      stray: clean(copy.textContent),
    };
  }, topic);

  const found = {};
  for (const [i, topic] of policyTopics.entries()) {
    const model = policyPage(topic);
    const href = policyHref(topic);
    const want = { status: 200, path: href, h1: model.title, items: model.items, stray: '' };
    const n = String(i + 1).padStart(2, '0');

    // ---- footer link from the home page -----------------------------------
    await page.goto(`${BASE_URL}/`);
    await settle(page);
    const link = page.locator('footer').getByRole('link', { name: model.title, exact: true });
    if (await link.count()) {
      const before = rec.documents.length;
      await link.first().click();
      await settle(page);
      const status = rec.documents.length > before ? lastDocStatus(rec) : null;
      const shots = await capture(page, dir, `${n}-${topic}-from-footer`);
      checks.add({
        id: `policy-footer-link-${topic}`, title: `footer link "${model.title}" on / opens ${href}`,
        pass: status === 200 && new URL(page.url()).pathname === href,
        expected: { status: 200, path: href }, actual: { status, path: new URL(page.url()).pathname }, evidence: shots.map(rel),
        repro: `User path: ${BASE_URL}/ -> footer link "${model.title}"`,
      });
    } else {
      const shots = await capture(page, dir, `${n}-${topic}-home-footer`);
      checks.add({ id: `policy-footer-link-${topic}`, title: `footer link "${model.title}" on /`, pass: false, severity: 'precondition', expected: `footer link named "${model.title}"`, actual: 'not found', evidence: shots.map(rel) });
    }

    // ---- the page itself, opened directly ---------------------------------
    const resp = await page.goto(`${BASE_URL}${href}`);
    await settle(page);
    const shots = await capture(page, dir, `${n}-${topic}`);
    const article = await readArticle(topic);
    found[topic] = { status: resp?.status() ?? null, article };
    const actual = { status: resp?.status() ?? null, path: new URL(page.url()).pathname, h1: article?.h1 ?? null, items: article?.items ?? null, stray: article?.stray ?? null };
    checks.add({
      id: `policy-page-${topic}`, title: `${href} shows exactly the data's title and claims`,
      pass: JSON.stringify(actual) === JSON.stringify(want),
      expected: want, actual, evidence: [...shots.map(rel), 'policy-pages.json'],
      repro: `Open ${BASE_URL}${href}; compare article[data-policy="${topic}"] with policyPage("${topic}")`,
    });
  }
  writeJson(path.join(dir, 'policy-pages.json'), found);

  // ---- every claim on the pages of the journey -----------------------------
  const claimPages = {};
  for (const [i, route] of ['/', ...policyTopics.map(policyHref), '/lien-he/'].entries()) {
    const n = String(policyTopics.length + i + 1).padStart(2, '0');
    const slug = route === '/' ? 'home' : route.replace(/^\/|\/$/g, '');
    const resp = await page.goto(`${BASE_URL}${route}`);
    await settle(page);
    const shots = await capture(page, dir, `${n}-claims-${slug}`);
    const report = claimSurfaceReport(await page.content(), claims, requiredClaims(route));
    claimPages[route] = { status: resp?.status() ?? null, ...report };
    checks.add({
      id: `policy-claims-${slug}`, title: `${route}: every [data-claim] shows exactly claimText(id); the page's required claims are there`,
      pass: resp?.status() === 200 && report.found.length > 0 && report.problems.length === 0,
      expected: { status: 200, required: requiredClaims(route).filter((r) => !r.ifPresent), problems: [] },
      actual: { status: resp?.status() ?? null, found: report.found, problems: report.problems },
      evidence: [...shots.map(rel), 'claim-surfaces.json'],
      repro: `Open ${BASE_URL}${route}; compare each [data-claim] with claimText(id) (tests/helpers/claim-surfaces.mjs)`,
    });
  }
  writeJson(path.join(dir, 'claim-surfaces.json'), claimPages);

  const errors = jsConsoleErrors(rec);
  writeJson(path.join(dir, 'console-policy.json'), { console: rec.console, pageErrors: rec.pageErrors, httpErrors: rec.httpErrors });
  checks.add({
    id: 'policy-console', title: 'no JS console errors or page errors on the policy journey',
    pass: errors.length === 0 && rec.pageErrors.length === 0, expected: 0, actual: { consoleErrors: errors, pageErrors: rec.pageErrors }, evidence: ['console-policy.json'],
  });

  await ctx.close();
  return checks;
}
