// Astro `site` and canonical URLs. Acceptance: reports/fable-acceptance-dot2.md B16
// (Red Team #20: PUBLIC_SITE_URL is a local-measurement override only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTION_SITE, canonicalUrl, resolveSiteUrl } from '../src/lib/seo/site-url.ts';

test('site defaults to the www production origin', () => {
  assert.equal(PRODUCTION_SITE, 'https://www.noithatminhphuc.com');
  assert.equal(resolveSiteUrl({}), PRODUCTION_SITE);
  assert.equal(resolveSiteUrl({ PUBLIC_SITE_URL: '' }), PRODUCTION_SITE);
});

test('PUBLIC_SITE_URL is honoured only for an http loopback origin outside production', () => {
  assert.equal(resolveSiteUrl({ PUBLIC_SITE_URL: 'http://127.0.0.1:4380' }), 'http://127.0.0.1:4380');
  assert.equal(resolveSiteUrl({ PUBLIC_SITE_URL: 'http://localhost:4380/' }), 'http://localhost:4380');
  for (const prod of [{ VERCEL_ENV: 'production' }, { DEPLOY_ENV: 'production' }, { DEPLOY_ENV: 'production', VERCEL_ENV: 'preview' }]) {
    for (const value of ['http://127.0.0.1:4380', 'https://evil.test', 'x']) {
      assert.equal(resolveSiteUrl({ ...prod, PUBLIC_SITE_URL: value }), PRODUCTION_SITE, `${JSON.stringify(prod)} ${value}`);
    }
  }
  for (const notProd of [{ VERCEL_ENV: 'preview' }, { DEPLOY_ENV: 'preview' }, { DEPLOY_ENV: 'Production' }, {}]) {
    assert.equal(resolveSiteUrl({ ...notProd, PUBLIC_SITE_URL: 'http://127.0.0.1:4380' }), 'http://127.0.0.1:4380', JSON.stringify(notProd));
  }
  for (const value of ['https://evil.test', 'http://evil.test', 'https://127.0.0.1:4380', 'not a url']) {
    assert.throws(() => resolveSiteUrl({ PUBLIC_SITE_URL: value }), /PUBLIC_SITE_URL/, value);
  }
});

test('canonical URL is the page path on the site origin, with a trailing slash, no query or hash', () => {
  const c = (p) => canonicalUrl(PRODUCTION_SITE, p);
  assert.equal(c('/'), 'https://www.noithatminhphuc.com/');
  assert.equal(c('/lien-he'), 'https://www.noithatminhphuc.com/lien-he/');
  assert.equal(c('/lien-he?san-pham=x'), 'https://www.noithatminhphuc.com/lien-he/');
  assert.equal(c('/lien-he/#a'), 'https://www.noithatminhphuc.com/lien-he/');
  assert.equal(c('/san-pham/ghe-cafe/ghe-camping/'), 'https://www.noithatminhphuc.com/san-pham/ghe-cafe/ghe-camping/');
  assert.equal(canonicalUrl('http://127.0.0.1:4380', '/san-pham'), 'http://127.0.0.1:4380/san-pham/');
});
