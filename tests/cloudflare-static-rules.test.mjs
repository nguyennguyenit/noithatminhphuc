// public/_headers and public/_redirects as Cloudflare applies them, read from the source files (no
// build needed): the one site-wide CSP with exactly the agreed directives, the security headers and
// Cache-Control per path, and where each old URL lands. The checks that need the static output
// (every origin the built pages load is allowed, redirects land on built pages) stay in tests/dist.
// Moved from tests/dist/dist-csp.test.mjs and dist-catalog.test.mjs: they read only these source
// files, so in the dist suite they passed on an empty build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cspFor, headersFor, locationFor, parseHeaders, parseRedirects, redirectFor } from './helpers/cloudflare-rules.mjs';
// The old outdoor category: no longer a page (the shop sells no outdoor furniture).
const OUTDOOR = 'ban-ghe-ngoai-troi';

const EXPECTED = {
  'default-src': ["'self'"],
  'script-src': ["'self'", "'unsafe-inline'", 'https://www.googletagmanager.com'],
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  'font-src': ["'self'", 'https://fonts.gstatic.com'],
  'img-src': ["'self'", 'data:', 'https://content.pancake.vn', 'https://*.google-analytics.com', 'https://www.googletagmanager.com'],
  'connect-src': ["'self'", 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com', 'https://formspree.io'],
  'frame-ancestors': ["'none'"],
};

const { csp, directives } = cspFor('/');

test('the site-wide CSP header exists', () => {
  assert.ok(csp, 'Content-Security-Policy on /*');
});

const SECURITY = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
};

// Browser features the site never uses (no embeds, maps, location, payment or device access; the
// Zalo and phone actions are plain links): each is denied to every origin with an empty allowlist.
const DENIED_FEATURES = ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'accelerometer', 'gyroscope', 'magnetometer', 'browsing-topics'];

test('public/_headers: security headers on every path; /images/* is immutable once, after /*, no other Cache-Control', () => {
  const rules = parseHeaders();
  assert.deepEqual(rules.map((r) => r.pattern), ['/*', '/images/*']);
  for (const p of ['/', '/san-pham/', '/san-pham/ghe-cafe/ghe-camping/', '/images/logo.png']) {
    const h = headersFor(p);
    for (const [name, value] of Object.entries(SECURITY)) assert.equal(h[name], value, `${p}: ${name}`);
    assert.equal(h['content-security-policy'], csp, p);
    assert.ok(h['permissions-policy'], `${p}: permissions-policy`);
    // Obsolete: browsers dropped the XSS auditor, and the header can open leaks in old ones.
    assert.equal(h['x-xss-protection'], undefined, `${p}: no x-xss-protection`);
  }
  assert.equal(headersFor('/images/logo.png')['cache-control'], 'public, max-age=31536000, immutable');
  assert.equal(headersFor('/')['cache-control'], undefined, 'pages keep the host default Cache-Control');
  // Cloudflare joins a repeated header with ", ": a /*-wide Cache-Control would leak into /images/*
  // unless /images/* detaches it first. The detach holds against such a rule.
  const withWide = [{ ...rules[0], set: [...rules[0].set, ['cache-control', 'public, max-age=0']] }, rules[1]];
  assert.equal(headersFor('/images/logo.png', withWide)['cache-control'], 'public, max-age=31536000, immutable');
});

test('Permissions-Policy denies exactly the unused features, each with an empty allowlist', () => {
  const policy = headersFor('/')['permissions-policy'];
  const entries = policy.split(',').map((d) => d.trim().split('='));
  assert.deepEqual(entries.map(([name]) => name).sort(), [...DENIED_FEATURES].sort());
  for (const [name, allowlist] of entries) assert.equal(allowlist, '()', name);
});

test('CSP has exactly the agreed directives and sources', () => {
  assert.deepEqual(Object.keys(directives).sort(), Object.keys(EXPECTED).sort());
  for (const [name, values] of Object.entries(EXPECTED)) assert.deepEqual([...directives[name]].sort(), [...values].sort(), name);
  assert.doesNotMatch(csp, /unsafe-eval|sanity|wss:|blob:/i);
  assert.ok(!Object.values(directives).flat().includes('https:'), 'no bare https: source');
});

test('old URLs: where each one lands (outdoor -> all products, ghe -> ghe-cafe, studio -> home)', () => {
  const cases = {
    [`/san-pham/${OUTDOOR}`]: '/san-pham/',
    [`/san-pham/${OUTDOOR}/`]: '/san-pham/',
    [`/san-pham/${OUTDOOR}/ban-ghe-cnc`]: '/san-pham/',
    [`/san-pham/${OUTDOOR}/ban-ghe-cnc/`]: '/san-pham/',
    '/san-pham/ghe': '/san-pham/ghe-cafe/',
    '/san-pham/ghe/': '/san-pham/ghe-cafe/',
    '/san-pham/tat-ca': '/san-pham/',
    '/san-pham/tat-ca/': '/san-pham/',
    '/studio': '/',
    '/studio/': '/',
    '/studio/desk/structure': '/',
    '/san-pham/': null,
    '/san-pham/ghe-cafe/': null,
  };
  for (const [from, to] of Object.entries(cases)) assert.equal(locationFor(from), to, from);
});

test('/san-pham/tat-ca (no category of that slug) 301s to the all-products page in one hop', () => {
  for (const from of ['/san-pham/tat-ca', '/san-pham/tat-ca/']) {
    assert.equal(locationFor(from), '/san-pham/', from);
    assert.equal(redirectFor(from).status, 301, from);
  }
  assert.equal(redirectFor('/san-pham/'), null, 'one hop: /san-pham/ is the page');
  // The static alias beats the catalog placeholder, which would otherwise land on a 404.
  assert.notEqual(locationFor('/san-pham/tat-ca'), '/san-pham/tat-ca/');
});

test('/sitemap.xml lands on the sitemap index the build writes, as a file (no trailing slash)', () => {
  assert.equal(locationFor('/sitemap.xml'), '/sitemap-index.xml');
  assert.equal(redirectFor('/sitemap.xml').status, 301);
  assert.equal(redirectFor('/sitemap-index.xml'), null, 'one hop');
});

test('a page URL without its trailing slash 301s to the canonical slash form; the slash form stays', () => {
  const pages = [
    '/san-pham/', '/bo-suu-tap/', '/cong-trinh/', '/theo-kieu-quan/', '/blog/', '/chinh-sach-giao-hang/', '/chinh-sach-bao-hanh/',
    '/san-pham/ghe-cafe/', '/san-pham/ban-cafe/', '/san-pham/ghe-xep/', '/san-pham/ghe-cafe/ghe-camping/', '/san-pham/xe-quay-cafe/xe-quay-cafe/',
  ];
  for (const p of pages) {
    const from = p.slice(0, -1);
    assert.equal(locationFor(from), p, from);
    assert.equal(redirectFor(from).status, 301, from);
    assert.equal(redirectFor(p), null, `${p} is the page itself`);
  }
  assert.equal(redirectFor('/'), null);
});

test('files, the Worker routes and removed demo posts are never redirected', () => {
  const untouched = [
    '/robots.txt', '/sitemap-index.xml', '/sitemap-0.xml', '/catalog-public.json', '/build-info.json', '/favicon.svg',
    '/images/logo.png', '/_astro/index.abc123.css', '/_astro/page.js', '/lien-he', '/lien-he/', '/api/pos-webhook', '/api/pos-webhook/',
    '/api/rebuild-cron', '/api/freshness-cron', '/blog/xu-huong-noi-that-bac-au-2024', '/404.html',
  ];
  for (const p of untouched) assert.equal(redirectFor(p), null, p);
  // No rule source is a bare one-segment placeholder or a root splat: either would match /robots.txt.
  for (const r of parseRedirects()) assert.doesNotMatch(r.source, /^\/(:[A-Za-z]\w*|\*)\/?$/, r.raw);
});

test('the catalog placeholders come after the outdoor rules (first dynamic rule wins); the removed category leaves in one hop', () => {
  const rules = parseRedirects();
  const at = (source) => rules.findIndex((r) => r.source === source);
  assert.ok(at(`/san-pham/${OUTDOOR}/:slug`) !== -1 && at(`/san-pham/${OUTDOOR}/:slug`) < at('/san-pham/:category/:slug'));
  assert.equal(locationFor(`/san-pham/${OUTDOOR}/ban-ghe-cnc`), '/san-pham/');
  for (const from of [`/san-pham/${OUTDOOR}`, `/san-pham/${OUTDOOR}/`]) {
    assert.equal(redirectFor(from).status, 301, from);
    assert.notEqual(redirectFor(from).source, '/san-pham/:category', `${from}: a static rule, not the catalog slash rule`);
  }
  assert.equal(redirectFor('/san-pham/'), null, 'one hop: /san-pham/ is the page');
  assert.equal(locationFor('/san-pham/ghe'), '/san-pham/ghe-cafe/', 'the static rule beats /san-pham/:category');
});
