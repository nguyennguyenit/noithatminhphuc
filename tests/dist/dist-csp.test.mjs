// The static output and the site's one Content-Security-Policy (public/_headers) agree: every
// external origin the built pages load is allowed. The checks on public/_headers alone (the CSP
// exists, its exact directives, security headers per path) are in tests/cloudflare-static-rules.test.mjs.
// Acceptance: reports/fable-acceptance-dot2.md B11 (Red Team #16).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cspFor } from '../helpers/cloudflare-rules.mjs';
import { assertFreshBuild, htmlPages, page } from './dist-helpers.mjs';

assertFreshBuild();

const { directives } = cspFor('/');

const allows = (directive, origin) => directives[directive].some((src) => {
  if (src === origin) return true;
  const m = src.match(/^https:\/\/\*\.(.+)$/);
  return Boolean(m) && origin.startsWith('https://') && origin.endsWith(`.${m[1]}`);
});

test('every external origin the static pages load is allowed by the matching directive', () => {
  const seen = { 'img-src': new Set(), 'script-src': new Set(), 'style-src': new Set() };
  for (const f of htmlPages()) {
    const root = page(f);
    const add = (directive, url) => {
      if (!url || !/^https?:\/\//.test(url)) return;
      seen[directive].add(new URL(url).origin);
    };
    root.querySelectorAll('img').forEach((el) => add('img-src', el.getAttribute('src')));
    root.querySelectorAll('script[src]').forEach((el) => add('script-src', el.getAttribute('src')));
    root.querySelectorAll('link[rel="stylesheet"]').forEach((el) => add('style-src', el.getAttribute('href')));
  }
  assert.ok(seen['img-src'].has('https://content.pancake.vn'), 'positive control: POS images are loaded');
  for (const [directive, origins] of Object.entries(seen)) {
    for (const origin of origins) assert.ok(allows(directive, origin), `${directive} does not allow ${origin}`);
  }
});
