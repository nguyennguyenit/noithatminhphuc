// Policy pages in the built output (dist/). Run after a build:
//   env -u PANCAKE_POS_SHOP_API_KEY -u VERCEL_ENV -u DEPLOY_ENV pnpm build && node --test tests/dist/dist-policy.test.mjs
//
// For every route of tests/helpers/policy-routes.mjs whose static file is in dist/, the checkers of
// tests/helpers/policy-checker.mjs run in full: closed allowlist over the article, title/description
// metas and JSON-LD strings; the route's allowlist sentences present; layout, title, canonical,
// indexing; listed once in the sitemap, not disallowed by robots.txt. A route with no built page
// is skipped (not failed): the pages come from a separate content change. The mutation controls
// that prove these checkers red live in tests/policy-guard.test.mjs (fixture pages, no dist/).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POLICY_ROUTES } from '../helpers/policy-routes.mjs';
import { checkContent, checkSitemap, checkStructure, descriptionOf, locs, robotsBlocking } from '../helpers/policy-checker.mjs';
import { SITE, assertFreshBuild, existsInOutput, readStatic } from './dist-helpers.mjs';

assertFreshBuild();

const routes = Object.values(POLICY_ROUTES);
const present = routes.filter((r) => existsInOutput(r.path));
const skip = (r) => (present.includes(r) ? false : `dist/${r.file} chưa có: trang ${r.path} chưa được build`);

const readSitemaps = () => {
  assert.ok(existsInOutput('/sitemap-index.xml'), 'thiếu dist/sitemap-index.xml');
  return locs(readStatic('sitemap-index.xml'), 'sitemap').map((loc) => {
    const url = new URL(loc);
    assert.equal(url.origin, SITE, `sitemap-index trỏ ra ngoài ${SITE}: ${loc}`);
    assert.ok(existsInOutput(url.pathname), `sitemap-index trỏ tới file không có: ${loc}`);
    return readStatic(url.pathname.slice(1));
  });
};

for (const route of routes) {
  const html = () => readStatic(route.file);

  test(`${route.path}: F1–F2 complete HTML file prerendered`, { skip: skip(route) }, () => {
    assert.match(html(), /^<!DOCTYPE html>/i);
    assert.match(html(), /<\/html>\s*$/i);
  });

  test(`${route.path}: structure (layout, H1, title, description, canonical, indexable, Zalo link)`, { skip: skip(route) }, () => {
    assert.deepEqual(checkStructure(html(), route), []);
  });

  test(`${route.path}: every text unit is an allowlist sentence of this route or a structural string; all its sentences present`, { skip: skip(route) }, () => {
    assert.deepEqual(checkContent(html(), route), []);
  });

  test(`${route.path}: S2 listed once in sitemap, S3 not disallowed`, { skip: skip(route) }, () => {
    assert.deepEqual(checkSitemap(readSitemaps(), route), []);
    if (existsInOutput('/robots.txt')) assert.deepEqual(robotsBlocking(readStatic('robots.txt'), route), []);
  });
}

test('D4(f): the built policy pages have distinct descriptions', { skip: present.length < 2 ? 'ít hơn hai trang chính sách được build' : false }, () => {
  const descriptions = present.map((r) => descriptionOf(readStatic(r.file)));
  assert.equal(new Set(descriptions).size, descriptions.length);
});

test('S1: every sitemap in sitemap-index.xml exists', () => {
  assert.ok(readSitemaps().length > 0);
});
