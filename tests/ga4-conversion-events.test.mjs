// GA4 tag and conversion events: no tag (and no request to Google) without PUBLIC_GA4_ID, events
// carry only listed parameters with fixed values, and nothing a visitor typed can reach GA4.
// Run without a browser: the pure modules are imported as is, the wiring is read from the sources.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import { ga4HeadHtml, resolveGa4Id } from '../src/lib/analytics/ga4-tag.ts';
import {
  CONVERSION_EVENTS,
  FETCH_LEAD_ORIGIN,
  leadAccepted,
  leadFetchAllowed,
  linkConversion,
  sanitizeConversionParams,
  sendConversion,
} from '../src/lib/analytics/conversion-events.ts';
import { initConversionTracking } from '../src/lib/analytics/conversion-tracking-client.ts';
import { installQuoteFormHarness } from './helpers/fake-quote-form.mjs';
import { contact, workshops } from '../src/config/site.ts';
import { cspFor } from './helpers/cloudflare-rules.mjs';
import { SECURITY_HEADERS } from '../src/lib/http/security-headers.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

// What a visitor types into the quote forms: none of it may appear in an event.
const PII = {
  name: 'Nguyễn Văn A',
  phone: '0900000000',
  email: 'khach@example.com',
  message: 'Cần 30 ghế, gọi tôi lúc 9h',
  quantity: '20 ghế nhựa',
  area: 'Hà Nội',
  product: 'Ghế gỗ cao su',
  page_location: 'https://www.noithatminhphuc.com/lien-he/?phone=0900000000',
};

function srcFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? srcFiles(path) : [path];
  });
}

test('PUBLIC_GA4_ID: unset or blank is off, a Measurement ID is on, anything else fails the build', () => {
  for (const raw of [undefined, '', '   ']) assert.equal(resolveGa4Id(raw), null, String(raw));
  assert.equal(resolveGa4Id(' G-AB12CD34EF '), 'G-AB12CD34EF');
  for (const raw of ['UA-12345-1', 'G-', 'g-ab12cd34', 'G-AB12"><script>', 'GTM-ABCD123', 'G-AB12 CD34']) {
    assert.throws(() => resolveGa4Id(raw), /PUBLIC_GA4_ID/, raw);
  }
});

test('without an ID the head gets no script at all; with one, gtag.js and the config', () => {
  assert.equal(ga4HeadHtml(null), '');
  assert.equal(ga4HeadHtml(resolveGa4Id(undefined)), '');
  const html = ga4HeadHtml('G-AB12CD34EF');
  assert.match(html, /<script async src="https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-AB12CD34EF"><\/script>/);
  assert.match(html, /gtag\('config','G-AB12CD34EF',\{page_location:[\w.]+\(location\.href\),page_referrer:[\w.]+\(document\.referrer\)\}\)/);
  assert.throws(() => ga4HeadHtml('G-x"y'), /PUBLIC_GA4_ID/);
});

test('the document renders the GA4 head only from ga4HeadHtml(PUBLIC_GA4_ID), and no other source loads Google', () => {
  const layout = read('src/layouts/BaseDocument.astro');
  assert.match(layout, /ga4HeadHtml\(resolveGa4Id\(import\.meta\.env\.PUBLIC_GA4_ID\), ga4Paths\)/);
  assert.match(layout, /\{ga4Head && <Fragment set:html=\{ga4Head\} \/>\}/);
  // gtag.js, the dataLayer and direct gtag() calls live only in the two analytics modules.
  const allowed = ['src/lib/analytics/ga4-tag.ts', 'src/lib/analytics/conversion-events.ts', 'src/lib/http/security-headers.ts'];
  const offenders = srcFiles(join(ROOT, 'src'))
    .map((path) => ({ rel: relative(ROOT, path), text: readFileSync(path, 'utf8') }))
    .filter(({ rel, text }) => !allowed.includes(rel) && /googletagmanager|google-analytics|dataLayer|\bgtag\s*\(/.test(text))
    .map(({ rel }) => rel);
  assert.deepEqual(offenders, []);
});

test('every event parameter has a closed list of fixed values', () => {
  assert.deepEqual(Object.keys(CONVERSION_EVENTS).sort(), ['click_call', 'click_zalo', 'generate_lead', 'quote_form_open', 'quote_submit']);
  for (const [event, params] of Object.entries(CONVERSION_EVENTS)) {
    for (const [key, values] of Object.entries(params)) {
      assert.ok(values.length > 0, `${event}.${key}`);
      for (const value of values) assert.match(value, /^[a-z_-]+$/, `${event}.${key}: ${value}`);
    }
  }
});

test('sanitize keeps only the listed keys with a listed value', () => {
  assert.deepEqual(sanitizeConversionParams('click_call', { link_location: 'header', ...PII }), { link_location: 'header' });
  assert.deepEqual(sanitizeConversionParams('generate_lead', { form_id: 'contact-form', ...PII }), { form_id: 'contact-form' });
  assert.deepEqual(sanitizeConversionParams('quote_submit', { form_id: PII.name }), {}, 'a free-text value is dropped');
  assert.deepEqual(sanitizeConversionParams('click_zalo', { link_location: 'header', form_id: 'quote-form' }), { link_location: 'header' }, 'a key of another event is dropped');
  assert.deepEqual(sanitizeConversionParams('quote_form_open', null), {});
  assert.deepEqual(sanitizeConversionParams('quote_form_open', Object.create({ form_id: 'quote-form' })), {}, 'inherited keys are ignored');
  assert.equal(sanitizeConversionParams('purchase', { form_id: 'quote-form' }), null, 'an unlisted event is refused');
  assert.equal(sanitizeConversionParams('__proto__', {}), null);
});

test('property: whatever a caller passes, an event holds only listed keys and listed values', () => {
  const events = Object.keys(CONVERSION_EVENTS);
  const value = fc.oneof(fc.string(), fc.constantFrom(...Object.values(PII)), fc.constantFrom('header', 'footer', 'quote-form', 'contact-form', 'main'), fc.integer(), fc.object());
  const key = fc.oneof(fc.string(), fc.constantFrom('link_location', 'form_id', ...Object.keys(PII)));
  fc.assert(
    fc.property(fc.constantFrom(...events), fc.dictionary(key, value), (event, params) => {
      const out = sanitizeConversionParams(event, params);
      const allowed = CONVERSION_EVENTS[event];
      for (const [k, v] of Object.entries(out)) {
        if (!Object.hasOwn(allowed, k) || !allowed[k].includes(v)) return false;
      }
      return true;
    }),
  );
});

test('sendConversion: nothing without gtag; with it, one event with the clean parameters and no PII', () => {
  assert.equal(sendConversion(undefined, 'click_call', { link_location: 'header' }), false);
  assert.equal(sendConversion({}, 'click_call', { link_location: 'header' }), false);
  const calls = [];
  const gtag = (...args) => calls.push(args);
  assert.equal(sendConversion(gtag, 'generate_lead', { form_id: 'quote-form', ...PII }), true);
  assert.equal(sendConversion(gtag, 'click_call', { link_location: 'footer', ...PII }), true);
  assert.deepEqual(calls, [
    ['event', 'generate_lead', { form_id: 'quote-form' }],
    ['event', 'click_call', { link_location: 'footer' }],
  ]);
  const sent = JSON.stringify(calls);
  for (const [k, v] of Object.entries(PII)) assert.ok(!sent.includes(v), `${k} reached gtag`);
});

test('links: the site hotline is a call, its Zalo link a Zalo click, other links nothing', () => {
  assert.equal(linkConversion(contact.hotlineHref), 'click_call');
  assert.equal(linkConversion(contact.zaloHref), 'click_zalo');
  assert.equal(linkConversion(' TEL:0799169486 '), 'click_call');
  for (const href of ['/lien-he/', '#xuong', `mailto:${contact.email}`, workshops[0].mapUrl, 'https://www.facebook.com/banghecafe.ee/', 'http://zalo.me/0799169486', 'https://zalo.me.example.com/x', 'not a url']) {
    assert.equal(linkConversion(href), null, href);
  }
});

test('a lead counts only on a 2xx answer whose JSON says ok: true', () => {
  assert.equal(leadAccepted(200, { ok: true }), true);
  assert.equal(leadAccepted(200, { next: 'https://formspree.io/thanks', ok: true }), true);
  for (const [status, body] of [[200, null], [200, { ok: 'true' }], [200, { ok: false }], [200, 'ok'], [302, { ok: true }], [403, { ok: true }], [422, { errors: [] }], [500, { ok: true }], [0, null]]) {
    assert.equal(leadAccepted(status, body), false, `${status} ${JSON.stringify(body)}`);
  }
});

test('wiring: tracking calls pass fixed literals only, the quote forms post with POST', () => {
  const client = read('src/lib/analytics/conversion-tracking-client.ts');
  const dialog = read('src/components/quote/QuoteDialog.astro');
  assert.doesNotMatch(dialog, /trackConversion|import [^;]*analytics/, 'one script imports the events (no shared chunk)');
  const calls = [...client.matchAll(/\btrack(?:Conversion)?\(([^;]*?)\);/gs)].map((m) => m[1].replace(/\s+/g, ' ').trim()).filter((args) => !args.startsWith('...'));
  assert.ok(calls.length >= 5, `positive control: ${calls.length} calls found`);
  for (const args of calls) {
    assert.match(args, /^(conversion|'[a-z_]+'), \{ (form_id: (formId|'(quote-form|contact-form)')|link_location: linkLocation\(link\)) \},?$/, args);
  }
  assert.match(read('src/pages/lien-he.astro'), /<form [^>]*method="POST"[^>]*id="contact-form"/);
  assert.match(dialog, /<form method="POST"[^>]*id="quote-form"/);
  // Success is reported only from the endpoint's answer, never from the click.
  assert.match(client, /if \(!accepted\) \{[\s\S]*?postSnapshot\(form, action, snapshot\);[\s\S]*?return;[\s\S]*?\}\s*track\('generate_lead'/);
});

test('fetch only reaches the lead origin the CSP allows; every other endpoint keeps the classic post', () => {
  assert.ok(cspFor('/lien-he').directives['connect-src'].includes(FETCH_LEAD_ORIGIN), 'static CSP');
  const workerCsp = SECURITY_HEADERS.find(([name]) => name === 'Content-Security-Policy')[1];
  assert.match(workerCsp, /connect-src [^;]*https:\/\/formspree\.io[ ;]/, 'Worker CSP');
  assert.equal(leadFetchAllowed('https://formspree.io/f/abc123'), true);
  for (const action of ['http://127.0.0.1:4378/f/verify', 'http://formspree.io/f/abc', 'https://formspree.io.evil.test/f/abc', 'https://www.formspree.io/f/abc', 'https://example.com/f/abc', '/lien-he', '']) {
    assert.equal(leadFetchAllowed(action), false, action);
  }
});

// --- page URL: GA4 measures page_location and page_referrer by itself unless told otherwise ---

const GA4_ID = 'G-AB12CD34EF';

const SITE_ORIGIN = 'https://www.noithatminhphuc.com';
/** The routes the head script may report (what site-paths.ts builds from the site's own data). */
const KNOWN_PATHS = [
  '/', '/lien-he/', '/blog/', '/san-pham/', '/san-pham/ghe-cafe/', '/san-pham/ban-cafe/',
  '/san-pham/ghe-cafe/ghe-go-cao-su/', '/blog/bai-co-that/', '/chinh-sach-bao-hanh/',
];
const OTHER_PATH = '/(khac)';

/** Runs the head's inline GA4 script as a browser would and returns what it pushed to the dataLayer. */
function runGa4Head({ href, referrer, paths = KNOWN_PATHS, dynamic = [] }) {
  const inline = ga4HeadHtml(GA4_ID, { exact: paths, dynamic }).match(/<script>([\s\S]*?)<\/script>/)[1];
  const context = vm.createContext({ URL, URLSearchParams, Date, location: new URL(href), document: { referrer } });
  context.window = context;
  vm.runInContext(inline, context);
  return context.dataLayer.map((entry) => Array.from(entry));
}

/** The page_location / page_referrer the stream is configured with, which every hit of the page then carries. */
function configuredPage(layer) {
  const config = layer.find(([command]) => command === 'config');
  return { location: config?.[2]?.page_location, referrer: config?.[2]?.page_referrer };
}

const pageAt = (path, referrer = '') => configuredPage(runGa4Head({ href: `${SITE_ORIGIN}${path}`, referrer }));

test('page_location: origin and a known route; the query string and the hash are always dropped', () => {
  const page = pageAt('/lien-he/?phone=0900000000&name=Nguy%E1%BB%85n&email=khach%40example.com&q=1#ghi-chu');
  assert.equal(page.location, `${SITE_ORIGIN}/lien-he/`);
  const pushed = JSON.stringify(page);
  for (const secret of ['0900000000', 'khach', 'Nguy', 'ghi-chu']) assert.ok(!pushed.includes(secret), secret);
  assert.equal(pageAt('/').location, `${SITE_ORIGIN}/`);
  assert.equal(pageAt('/lien-he').location, `${SITE_ORIGIN}/lien-he/`, 'a path without its trailing slash is the same route');
  assert.equal(pageAt('/blog/bai-co-that/').location, `${SITE_ORIGIN}/blog/bai-co-that/`);
  assert.equal(pageAt('/san-pham/ghe-cafe/ghe-go-cao-su/').location, `${SITE_ORIGIN}/san-pham/ghe-cafe/ghe-go-cao-su/`);
});

test('page_location: a path that is not a route of the site is replaced by /(khac), so no personal data can ride in the path', () => {
  for (const path of [
    '/0912345678/',
    '/lien-he/a@b.com',
    '/lien-he/0912-345-678',
    '/blog/khach-0912345678/',
    '/blog/bai-khong-co/',
    '/san-pham/ghe-cafe/0912.345.678/',
    '/LIEN-HE/',
    '/lien-he/%2B84912345678',
    '/a%40b.com/',
    '//lien-he/',
  ]) {
    const page = pageAt(path);
    assert.equal(page.location, `${SITE_ORIGIN}${OTHER_PATH}`, path);
  }
});

test('page_location utm_*: only utm_source, utm_medium and utm_campaign, only a short lowercase code', () => {
  const kept = pageAt('/?utm_source=zalo&utm_medium=cpc&utm_campaign=khai-truong_12&utm_term=ghe&utm_content=a&utm_id=7&x=1');
  assert.equal(kept.location, `${SITE_ORIGIN}/?utm_source=zalo&utm_medium=cpc&utm_campaign=khai-truong_12`);
  for (const value of ['Zalo', 'a'.repeat(41), '', 'a b', 'a.b', 'a+b', 'a%40b.com', 'a@b.com', 'a%2540b.com', 'ghế']) {
    assert.equal(pageAt(`/?utm_source=${value}`).location, `${SITE_ORIGIN}/`, `utm_source=${value}`);
  }
  assert.equal(pageAt(`/?utm_source=${'a'.repeat(40)}`).location, `${SITE_ORIGIN}/?utm_source=${'a'.repeat(40)}`);
});

test('utm_* never carries a phone number, with or without separators', () => {
  for (const phone of ['0912 345 678', '0912.345.678', '0912-345-678', '+84 912 345 678', '%2B84%20912%20345%20678', '%2B84912345678', '0912345678', '84-912-345-678', '912_345_678']) {
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      const layer = runGa4Head({ href: `${SITE_ORIGIN}/?${key}=${phone}`, referrer: `https://ext.com/x?${key}=${phone}` });
      const pushed = JSON.stringify(layer);
      assert.ok(!/912|0912|345/.test(pushed), `${key}=${phone}: ${pushed}`);
    }
  }
  // A campaign code with a date is not a phone number.
  assert.equal(pageAt('/?utm_campaign=tet-2027-01').location, `${SITE_ORIGIN}/?utm_campaign=tet-2027-01`);
});

test('utm_* digit threshold (Trà, 7 digits and up): exactly 6 digits is kept, exactly 7 digits is dropped', () => {
  for (const value of ['ma123456', 'tet-2027-01', '123456', 'a1-b2-c3-d4_e5_f6']) {
    assert.equal(value.replace(/\D/g, '').length, 6, `${value} has 6 digits`);
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign']) {
      assert.equal(pageAt(`/?${key}=${value}`).location, `${SITE_ORIGIN}/?${key}=${value}`, `kept: ${key}=${value}`);
    }
  }
  for (const value of ['ma1234567', '1234567', 'a1-b2-c3-d4_e5_f6_7']) {
    assert.equal(value.replace(/\D/g, '').length, 7, `${value} has exactly 7 digits`);
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign']) {
      const layer = runGa4Head({ href: `${SITE_ORIGIN}/?${key}=${value}`, referrer: `https://ext.com/x?${key}=${value}` });
      assert.equal(configuredPage(layer).location, `${SITE_ORIGIN}/`, `dropped: ${key}=${value}`);
      assert.equal(configuredPage(layer).referrer, 'https://ext.com/', 'referrer keeps only the host');
    }
  }
});

test('page_referrer from another site: the host only, never a path, a query, a hash, a port or credentials', () => {
  for (const [referrer, want] of [
    ['https://ext.com/path/0912345678?email=a@b.com#f', 'https://ext.com/'],
    ['https://www.google.com/search?q=ghe+cafe+0912345678', 'https://www.google.com/'],
    ['http://user:pw@ext.com:8443/x?utm_source=zalo', 'http://ext.com/'],
    ['https://l.facebook.com/l.php?u=https%3A%2F%2Fwww.noithatminhphuc.com%2F%3Fphone%3D0912345678', 'https://l.facebook.com/'],
  ]) {
    assert.equal(pageAt('/', referrer).referrer, want, referrer);
  }
  for (const referrer of ['', 'not a url', 'javascript:alert(1)', 'data:text/html,0912345678', 'android-app://com.google.android.gm', 'ftp://ext.com/x']) {
    assert.equal(pageAt('/', referrer).referrer, '', referrer);
  }
});

test('page_referrer from another site whose host name holds 7 digits or more (a phone number): sent as (khac), same rule as utm_*', () => {
  for (const host of ['0912345678.example.org', '0912-345-678.example.org', 'shop.84912345678.vn', 'a1b2c3d4e5f6g7.example.com']) {
    const layer = runGa4Head({ href: `${SITE_ORIGIN}/`, referrer: `https://${host}/x?y=1` });
    assert.equal(configuredPage(layer).referrer, '(khac)', host);
    assert.ok(!JSON.stringify(layer).includes(host), `${host} never reaches the dataLayer`);
  }
  for (const [host, want] of [['a123456.example.org', 'https://a123456.example.org/'], ['www.google.com', 'https://www.google.com/'], ['zalo.me', 'https://zalo.me/']]) {
    assert.equal(pageAt('/', `https://${host}/x`).referrer, want, `${host}: 6 digits or fewer keeps the host`);
  }
});

/** The route patterns of src/pages for the pages that depend on data, with the concrete paths that exist in this build. */
const DYNAMIC_ROUTES = [
  { pattern: '/san-pham/[category]/[slug]/', paths: ['/san-pham/ghe-cafe/ghe-go-cao-su/', '/san-pham/ban-cafe/ban-go/'] },
  { pattern: '/blog/[slug]/', paths: ['/blog/bai-co-that/'] },
];
/** What the /lien-he/ page (the Worker) knows exactly: the fixed routes only, no product or post. */
const WORKER_EXACT = KNOWN_PATHS.filter((p) => !DYNAMIC_ROUTES.some((d) => d.paths.includes(p)));
const refOf = (referrer, dynamic = DYNAMIC_ROUTES) => configuredPage(runGa4Head({ href: `${SITE_ORIGIN}/lien-he/`, referrer, paths: WORKER_EXACT, dynamic })).referrer;

test('page_referrer from this site, a product or blog page that exists: reported as the route pattern of src/pages, never the slug and never /(khac)', () => {
  for (const [path, want] of [
    ['/san-pham/ghe-cafe/ghe-go-cao-su/', '/san-pham/[category]/[slug]/'],
    ['/san-pham/ban-cafe/ban-go/', '/san-pham/[category]/[slug]/'],
    ['/san-pham/ghe-cafe/ghe-go-cao-su', '/san-pham/[category]/[slug]/'],
    ['/san-pham/ghe-cafe/ghe-go-cao-su/?utm_source=zalo&phone=0912345678#x', '/san-pham/[category]/[slug]/'],
    ['/blog/bai-co-that/', '/blog/[slug]/'],
  ]) {
    assert.equal(refOf(`${SITE_ORIGIN}${path}`), `${SITE_ORIGIN}${want}`, path);
  }
  // The fixed routes keep their own path.
  assert.equal(refOf(`${SITE_ORIGIN}/blog/`), `${SITE_ORIGIN}/blog/`);
  assert.equal(refOf(`${SITE_ORIGIN}/san-pham/ghe-cafe/`), `${SITE_ORIGIN}/san-pham/ghe-cafe/`);
});

test('page_referrer from this site, a product or blog path that is not a page: /(khac)', () => {
  for (const path of ['/san-pham/ghe-cafe/khong-co/', '/san-pham/khong-co/ghe-go-cao-su/', '/blog/khong-co/', '/blog/khach-0912345678/', '/san-pham/ghe-cafe/0912345678/', '/blog/a@b.com/']) {
    assert.equal(refOf(`${SITE_ORIGIN}${path}`), `${SITE_ORIGIN}${OTHER_PATH}`, path);
  }
});

test('page_location of a product or blog page stays its own path (only the referrer is reported as the pattern)', () => {
  const page = configuredPage(runGa4Head({ href: `${SITE_ORIGIN}/san-pham/ghe-cafe/ghe-go-cao-su/`, referrer: '', dynamic: DYNAMIC_ROUTES }));
  assert.equal(page.location, `${SITE_ORIGIN}/san-pham/ghe-cafe/ghe-go-cao-su/`);
});

test('page_referrer from the site itself: a known route without the query, anything else /(khac)', () => {
  assert.equal(pageAt('/lien-he/', `${SITE_ORIGIN}/blog/bai-co-that/?phone=0912345678#x`).referrer, `${SITE_ORIGIN}/blog/bai-co-that/`);
  assert.equal(pageAt('/lien-he/', `${SITE_ORIGIN}/blog`).referrer, `${SITE_ORIGIN}/blog/`);
  assert.equal(pageAt('/lien-he/', `${SITE_ORIGIN}/0912345678/`).referrer, `${SITE_ORIGIN}${OTHER_PATH}`);
  assert.equal(pageAt('/lien-he/', `${SITE_ORIGIN}/blog/a@b.com`).referrer, `${SITE_ORIGIN}${OTHER_PATH}`);
});

test('property: whatever the URL and the referrer hold, the config carries a known route, utm codes and a bare host only', () => {
  const junk = fc.oneof(fc.string(), fc.constantFrom('0912 345 678', '0912.345.678', '0912-345-678', '+84 912 345 678', 'a@b.com', 'khach@example.com'));
  const code = /^[a-z0-9_-]{1,40}$/;
  fc.assert(
    fc.property(junk, junk, junk, junk, fc.constantFrom('', 'ext.com', 'www.noithatminhphuc.com'), (path, query, hash, ref, refHost) => {
      const href = `${SITE_ORIGIN}/${encodeURIComponent(path)}?${encodeURIComponent(query)}=${encodeURIComponent(query)}&utm_source=${encodeURIComponent(query)}#${encodeURIComponent(hash)}`;
      const referrer = refHost ? `https://${refHost}/${encodeURIComponent(path)}?${encodeURIComponent(ref)}#${encodeURIComponent(hash)}` : ref;
      const page = configuredPage(runGa4Head({ href, referrer }));
      const loc = new URL(page.location);
      const okPath = KNOWN_PATHS.includes(loc.pathname) || loc.pathname === OTHER_PATH;
      const okQuery = [...loc.searchParams].every(([k, v]) => /^utm_(source|medium|campaign)$/.test(k) && code.test(v) && v.replace(/\D/g, '').length < 7);
      const okHash = loc.hash === '';
      let okReferrer = page.referrer === '';
      if (!okReferrer) {
        const r = new URL(page.referrer);
        okReferrer = r.search === '' && r.hash === '' && r.username === '' && r.port === '' && (r.origin === SITE_ORIGIN ? KNOWN_PATHS.includes(r.pathname) || r.pathname === OTHER_PATH : r.pathname === '/');
      }
      return loc.origin === SITE_ORIGIN && okPath && okQuery && okHash && okReferrer;
    }),
    { numRuns: 300 },
  );
});

test('page_location, page_referrer: an empty or non-http(s) value stays empty, nothing else in the dataLayer carries the raw URL', () => {
  const layer = runGa4Head({ href: `${SITE_ORIGIN}/lien-he/?phone=0900000000#ghi-chu`, referrer: 'not a url' });
  assert.equal(configuredPage(layer).referrer, '');
  const pushed = JSON.stringify(layer);
  for (const secret of ['0900000000', 'ghi-chu']) assert.ok(!pushed.includes(secret), secret);
});

test('the route list: every page file of src/pages, every category, policy topic, product and published post', async () => {
  const { knownSitePaths, staticSitePaths } = await import('../src/lib/analytics/site-paths.ts');
  const { CATEGORY_ORDER } = await import('../src/lib/catalog/taxonomy.ts');
  const { policyTopics } = await import('../src/lib/shop-policy/shop-policy.ts');
  const pagesDir = join(ROOT, 'src/pages');
  // Pages with no [param] in their file name: /x.astro -> /x/, x/index.astro -> /x/, index.astro -> /.
  // 404.astro is no route: it answers any unknown path, and an unknown path is never reported.
  const plain = srcFiles(pagesDir)
    .map((path) => relative(pagesDir, path).split(sep).join('/'))
    .filter((rel) => rel.endsWith('.astro') && !/[[\]]/.test(rel) && rel !== '404.astro')
    .map((rel) => rel.replace(/\.astro$/, '').replace(/(^|\/)index$/, ''))
    .map((route) => (route ? `/${route}/` : '/'));
  const fixed = staticSitePaths();
  for (const path of plain) assert.ok(fixed.includes(path), `${path} is a page of the site but not in the route list`);
  for (const category of CATEGORY_ORDER) assert.ok(fixed.includes(`/san-pham/${category}/`), category);
  for (const topic of policyTopics) assert.ok(fixed.includes(`/chinh-sach-${topic}/`), topic);
  const all = knownSitePaths({ products: [{ category: 'ghe-cafe', slug: 'ghe-a' }], blogSlugs: ['bai-1'] });
  for (const path of [...fixed, '/san-pham/ghe-cafe/ghe-a/', '/blog/bai-1/']) assert.ok(all.includes(path), path);
  assert.equal(new Set(all).size, all.length, 'no duplicates');
  assert.ok(all.every((p) => p.startsWith('/') && p.endsWith('/')), 'every route is written /x/');
  assert.ok(!all.some((p) => /[\s?#@%]/.test(p)), 'no route holds a character a visitor could use to carry data');
});

test('wiring: prerendered pages get the route list of the build; the on-demand /lien-he/ page only the fixed routes and no catalog code', () => {
  const layout = read('src/layouts/BaseLayout.astro');
  assert.match(layout, /resolveGa4Id\(import\.meta\.env\.PUBLIC_GA4_ID\) \? await builtSiteRoutes\(\) : \{ exact: \[\], dynamic: \[\] \}/);
  assert.match(layout, /<BaseDocument \{\.\.\.Astro\.props\} ga4Paths=\{ga4Paths\}>/);
  for (const slot of ['head', 'header', 'footer']) assert.match(layout, new RegExp(`<slot name="${slot}" slot="${slot}" />`), slot);
  const contact = read('src/pages/lien-he.astro');
  assert.match(contact, /<BaseDocument\s+ga4Paths=\{workerSiteRoutes\(\)\}/);
  assert.doesNotMatch(contact, /layouts\/BaseLayout|site-paths-build|build-catalog|load-posts/, 'the Worker page must not pull the catalog or the blog');
});

// --- the quote form while the lead endpoint answers ---

const QUOTE_FIELDS = [
  ['subject', 'hidden', 'Nhận báo giá'],
  ['product', 'hidden', 'Ghế A'],
  ['name', 'text', ''],
  ['phone', 'text', ''],
  ['message', 'text', ''],
];

/** A visitor filled the quote form for product A and pressed send; the endpoint has not answered yet. */
async function sendWhileWaiting(run) {
  const page = installQuoteFormHarness({ fields: QUOTE_FIELDS });
  try {
    initConversionTracking({ getElementById: (id) => (id === 'quote-form' ? page.form : null), addEventListener() {} });
    page.type('name', 'Lan');
    page.type('phone', '0900000000');
    page.type('message', 'Cần 10 ghế Ghế A');
    const flow = page.submit();
    assert.equal(page.requests.length, 1, 'one request sent');
    assert.equal(page.requests[0].body.get('product'), 'Ghế A');
    await run(page, flow);
  } finally {
    page.restore();
  }
}

test('quote form: the form cannot be edited while the request is in flight (inert) and is released after', async () => {
  await sendWhileWaiting(async (page, flow) => {
    assert.equal(page.form.inert, true, 'locked while waiting');
    page.requests[0].answer(200, { ok: true });
    await flow;
    assert.equal(page.form.inert, false, 'released after the answer');
  });
});

test('quote form, answer 200: data the visitor changed while waiting is not wiped by the reset', async () => {
  await sendWhileWaiting(async (page, flow) => {
    page.type('message', 'Đổi ý: cần 30 ghế Ghế B');
    page.type('product', 'Ghế B');
    page.requests[0].answer(200, { ok: true });
    await flow;
    assert.equal(page.value('message'), 'Đổi ý: cần 30 ghế Ghế B');
    assert.equal(page.value('product'), 'Ghế B');
    assert.equal(page.sent.hidden, true, 'the confirmation is for the old request, not shown over a changed form');
    assert.deepEqual(page.events.map((e) => e[1]), ['quote_submit', 'generate_lead'], 'the lead that was stored still counts');
  });
});

test('quote form, answer 200 with nothing changed: the form resets and the confirmation shows', async () => {
  await sendWhileWaiting(async (page, flow) => {
    page.requests[0].answer(200, { ok: true });
    await flow;
    assert.equal(page.value('name'), '');
    assert.equal(page.value('message'), '');
    assert.equal(page.value('product'), 'Ghế A', 'the product still named by the dialog stays');
    assert.equal(page.sent.hidden, false);
    assert.deepEqual(page.posts, []);
  });
});

test('quote form, answer 500: the classic fallback post sends what was submitted, not what changed meanwhile', async () => {
  await sendWhileWaiting(async (page, flow) => {
    page.type('message', 'Đổi ý: cần 30 ghế Ghế B');
    page.type('product', 'Ghế B');
    page.requests[0].answer(500, { ok: false });
    await flow;
    assert.equal(page.posts.length, 1, 'one fallback post');
    const sent = Object.fromEntries(page.posts[0].entries);
    assert.equal(sent.product, 'Ghế A');
    assert.equal(sent.message, 'Cần 10 ghế Ghế A');
    assert.equal(sent.phone, '0900000000');
    assert.equal(page.posts[0].action, 'https://formspree.io/f/abc123');
    assert.deepEqual(page.events.map((e) => e[1]), ['quote_submit'], 'no lead without a stored answer');
  });
});

test('quote form, network error: the fallback post carries the submitted data', async () => {
  await sendWhileWaiting(async (page, flow) => {
    page.type('message', 'sửa giữa chừng');
    page.requests[0].fail();
    await flow;
    assert.equal(page.posts.length, 1);
    assert.equal(Object.fromEntries(page.posts[0].entries).message, 'Cần 10 ghế Ghế A');
  });
});

// --- a request that never answers, and an analytics call that throws, must not lock the form ---

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('quote form: an endpoint that never answers times out, releases the form and falls back to the classic post of the submitted data', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await sendWhileWaiting(async (page, flow) => {
      assert.ok(page.requests[0].signal instanceof AbortSignal, 'the request can be aborted');
      page.type('message', 'sửa giữa chừng');
      mock.timers.tick(120_000);
      await Promise.race([flow, settle()]);
      assert.equal(page.form.inert, false, 'released after the timeout');
      assert.equal(page.button.disabled, false);
      assert.equal(page.posts.length, 1, 'classic post after the timeout');
      assert.equal(Object.fromEntries(page.posts[0].entries).message, 'Cần 10 ghế Ghế A');
      assert.deepEqual(page.events.map((e) => e[1]), ['quote_submit'], 'no lead without a stored answer');
    });
  } finally {
    mock.timers.reset();
  }
});

test('quote form: an answer in time does not leave a timer that aborts the next request', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await sendWhileWaiting(async (page, flow) => {
      const { signal } = page.requests[0];
      page.requests[0].answer(200, { ok: true });
      await flow;
      mock.timers.tick(120_000);
      assert.equal(signal.aborted, false, 'the timer was cleared with the answer');
    });
  } finally {
    mock.timers.reset();
  }
});

test('quote form: a gtag that throws never locks the form; the lead is still sent and released', async () => {
  const page = installQuoteFormHarness({ fields: QUOTE_FIELDS });
  try {
    globalThis.gtag = () => {
      throw new Error('gtag is broken');
    };
    initConversionTracking({ getElementById: (id) => (id === 'quote-form' ? page.form : null), addEventListener() {} });
    page.type('name', 'Lan');
    const flow = page.submit().catch((error) => error);
    await settle();
    assert.equal(page.requests.length, 1, 'the lead is sent although the event call threw');
    page.requests[0].answer(200, { ok: true });
    const outcome = await flow;
    assert.ok(!(outcome instanceof Error), `the submit flow did not throw: ${outcome}`);
    assert.equal(page.form.inert, false, 'released');
    assert.equal(page.button.disabled, false);
    assert.equal(page.sent.hidden, false, 'confirmation shown');
  } finally {
    page.restore();
  }
});
