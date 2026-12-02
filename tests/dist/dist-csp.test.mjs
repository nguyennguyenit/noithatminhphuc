// The one Content-Security-Policy for the site (public/_headers) and the static output agree:
// no Sanity, no 'unsafe-eval', GA4 allowed, every external origin the pages load is allowed.
// Acceptance: reports/fable-acceptance-dot2.md B11 (Red Team #16).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headersFor, parseHeaders } from '../helpers/cloudflare-rules.mjs';
import { assertFreshBuild, htmlPages, page } from './dist-helpers.mjs';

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

const csp = headersFor('/')['content-security-policy'];
const directives = Object.fromEntries(
  (csp ?? '').split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
    const [name, ...values] = d.split(/\s+/);
    return [name, values];
  }),
);

test('the site-wide CSP header exists', () => {
  assert.ok(csp, 'Content-Security-Policy on /*');
});

const SECURITY = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'x-xss-protection': '1; mode=block',
};

test('public/_headers: security headers on every path; /images/* is immutable once, after /*, no other Cache-Control', () => {
  const rules = parseHeaders();
  assert.deepEqual(rules.map((r) => r.pattern), ['/*', '/images/*']);
  for (const p of ['/', '/san-pham/', '/san-pham/ghe-cafe/ghe-camping/', '/images/logo.png']) {
    const h = headersFor(p);
    for (const [name, value] of Object.entries(SECURITY)) assert.equal(h[name], value, `${p}: ${name}`);
    assert.equal(h['content-security-policy'], csp, p);
  }
  assert.equal(headersFor('/images/logo.png')['cache-control'], 'public, max-age=31536000, immutable');
  assert.equal(headersFor('/')['cache-control'], undefined, 'pages keep the host default Cache-Control');
  // Cloudflare joins a repeated header with ", ": a /*-wide Cache-Control would leak into /images/*
  // unless /images/* detaches it first. The detach holds against such a rule.
  const withWide = [{ ...rules[0], set: [...rules[0].set, ['cache-control', 'public, max-age=0']] }, rules[1]];
  assert.equal(headersFor('/images/logo.png', withWide)['cache-control'], 'public, max-age=31536000, immutable');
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
