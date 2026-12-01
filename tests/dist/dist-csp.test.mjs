// The one Content-Security-Policy for the site (vercel.json) and the static output agree:
// no Sanity, no 'unsafe-eval', GA4 allowed, every external origin the pages load is allowed.
// Acceptance: reports/fable-acceptance-dot2.md B11 (Red Team #16).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO, assertFreshBuild, htmlPages, page } from './dist-helpers.mjs';

assertFreshBuild();

const EXPECTED = {
  'default-src': ["'self'"],
  'script-src': ["'self'", "'unsafe-inline'", 'https://www.googletagmanager.com'],
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  'font-src': ["'self'", 'https://fonts.gstatic.com'],
  'img-src': ["'self'", 'data:', 'https://content.pancake.vn', 'https://*.google-analytics.com', 'https://www.googletagmanager.com'],
  'connect-src': ["'self'", 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'],
  'frame-ancestors': ["'none'"],
};

const vercel = JSON.parse(readFileSync(path.join(REPO, 'vercel.json'), 'utf8'));
const csp = vercel.headers?.find((h) => h.source === '/(.*)')?.headers.find((h) => h.key === 'Content-Security-Policy')?.value;
const directives = Object.fromEntries(
  (csp ?? '').split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
    const [name, ...values] = d.split(/\s+/);
    return [name, values];
  }),
);

test('the site-wide CSP header exists', () => {
  assert.ok(csp, 'Content-Security-Policy on source /(.*)');
});

test('CSP has exactly the agreed directives and sources', () => {
  assert.deepEqual(Object.keys(directives).sort(), Object.keys(EXPECTED).sort());
  for (const [name, values] of Object.entries(EXPECTED)) assert.deepEqual([...directives[name]].sort(), [...values].sort(), name);
  assert.doesNotMatch(csp, /unsafe-eval|sanity|wss:|blob:/i);
  assert.ok(!Object.values(directives).flat().includes('https:'), 'no bare https: source');
});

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
