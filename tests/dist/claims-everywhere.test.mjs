// Every shop claim on every page of the static build is the claim from src/data/shop-policy.json
// (the single source of truth), verbatim: each [data-claim] element's whole text equals claimText(id),
// and each page shows the claims it must (tests/helpers/claim-surfaces.mjs: header warranty and
// footer hours on every page, the home page's WhyChooseUs, service band and quote block, the service
// band of every product page). /lien-he/ is rendered on demand, so the verify feature policy-pages
// checks it on the dev server with the same helper.
// No JSON-LD carries opening hours: the days of the week are not confirmed and the SEO rule keeps
// hours out of schema.org (Trà 03/12 12:33); hours are claim text only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import raw from '../../src/data/shop-policy.json' with { type: 'json' };
import { claimText } from '../../src/lib/shop-policy/shop-policy.ts';
import { claimSurfaceReport, requiredClaims } from '../helpers/claim-surfaces.mjs';
import { assertFreshBuild, htmlPages, jsonLdBlocks, page, pathOfFile, readStatic } from './dist-helpers.mjs';

assertFreshBuild();

const claims = Object.fromEntries(Object.keys(raw.claims).map((id) => [id, claimText(id)]));
const PRODUCT_PAGE = /^san-pham\/[^/]+\/[^/]+\/index\.html$/;
const reportOf = (f) => claimSurfaceReport(readStatic(f), claims, requiredClaims(pathOfFile(f)));

test('every [data-claim] on every built page is exactly claimText(id), and each page has its required claims', () => {
  const pages = htmlPages();
  const problems = pages.flatMap((f) => reportOf(f).problems.map((p) => `${f}: ${p}`));
  assert.deepEqual(problems, []);
  const shown = pages.reduce((n, f) => n + reportOf(f).found.length, 0);
  assert.ok(shown >= pages.length, `positive control: ${shown} claim elements on ${pages.length} pages`);
});

test('home page: warranty in the header, WhyChooseUs and service band; both hours in the quote block and the footer', () => {
  const { found, problems } = reportOf('index.html');
  assert.deepEqual(problems, []);
  const count = (id) => found.filter((c) => c.id === id).length;
  assert.equal(count('warranty'), 3);
  assert.equal(count('consultationHours'), 2);
  assert.equal(count('warehouseHours'), 2);
});

test('every product page shows the warranty claim in its service band', () => {
  const products = htmlPages().filter((f) => PRODUCT_PAGE.test(f));
  assert.ok(products.length >= 1, 'positive control: product pages were built');
  for (const f of products) {
    const main = page(f).querySelector('main');
    assert.ok(main, `${f}: no <main>`);
    assert.deepEqual(claimSurfaceReport(main.toString(), claims, [{ id: 'warranty', within: 'main' }]).problems, [], f);
  }
});

test('every page footer shows both hour claims, verbatim, consultation first', () => {
  const withFooter = htmlPages().filter((f) => page(f).querySelector('footer'));
  assert.ok(withFooter.length >= 30, `pages with a footer: ${withFooter.length}`);
  for (const f of withFooter) {
    const ids = page(f).querySelector('footer').querySelectorAll('[data-claim]').map((el) => el.getAttribute('data-claim'));
    assert.deepEqual(ids, ['consultationHours', 'warehouseHours'], f);
  }
});

test('no JSON-LD block on any page has an openingHours* key, at any depth', () => {
  const keys = [];
  const walk = (v, at) => {
    if (Array.isArray(v)) v.forEach((x) => walk(x, at));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys.push(`${at}: ${k}`); walk(x, at); }
  };
  let blocks = 0;
  for (const f of htmlPages()) for (const b of jsonLdBlocks(page(f))) { blocks += 1; walk(b, f); }
  assert.ok(blocks >= 1 && keys.includes('index.html: telephone'), `positive control: ${blocks} JSON-LD blocks, Organization on /`);
  assert.deepEqual(keys.filter((k) => /: openingHours/i.test(k)), []);
});
