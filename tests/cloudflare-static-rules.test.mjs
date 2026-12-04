// public/_headers and public/_redirects as Cloudflare applies them, read from the source files (no
// build needed): the one site-wide CSP with exactly the agreed directives, the security headers and
// Cache-Control per path, and where each old URL lands. The checks that need the static output
// (every origin the built pages load is allowed, redirects land on built pages) stay in tests/dist.
// Moved from tests/dist/dist-csp.test.mjs and dist-catalog.test.mjs: they read only these source
// files, so in the dist suite they passed on an empty build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cspFor, headersFor, parseHeaders, redirectFor } from './helpers/cloudflare-rules.mjs';
import { OUTDOOR_CATEGORY_SLUG as OUTDOOR } from '../src/lib/catalog/taxonomy.ts';

const EXPECTED = {
  'default-src': ["'self'"],
  'script-src': ["'self'", "'unsafe-inline'", 'https://www.googletagmanager.com'],
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  'font-src': ["'self'", 'https://fonts.gstatic.com'],
  'img-src': ["'self'", 'data:', 'https://content.pancake.vn', 'https://*.google-analytics.com', 'https://www.googletagmanager.com'],
  'connect-src': ["'self'", 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'],
  'frame-ancestors': ["'none'"],
};

const { csp, directives } = cspFor('/');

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

test('old URLs: where each one lands (outdoor -> its category page, ghe -> ghe-cafe, studio -> home)', () => {
  const cases = {
    [`/san-pham/${OUTDOOR}`]: `/san-pham/${OUTDOOR}/`,
    [`/san-pham/${OUTDOOR}/ban-ghe-cnc`]: `/san-pham/${OUTDOOR}/`,
    [`/san-pham/${OUTDOOR}/ban-ghe-cnc/`]: `/san-pham/${OUTDOOR}/`,
    [`/san-pham/${OUTDOOR}/`]: null,
    '/san-pham/ghe': '/san-pham/ghe-cafe/',
    '/san-pham/ghe/': '/san-pham/ghe-cafe/',
    '/studio': '/',
    '/studio/': '/',
    '/studio/desk/structure': '/',
    '/san-pham/': null,
    '/san-pham/ghe-cafe/': null,
  };
  for (const [from, to] of Object.entries(cases)) assert.equal(redirectFor(from)?.destination ?? null, to, from);
});
