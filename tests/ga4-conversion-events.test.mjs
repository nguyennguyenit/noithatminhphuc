// GA4 tag and conversion events: no tag (and no request to Google) without PUBLIC_GA4_ID, events
// carry only listed parameters with fixed values, and nothing a visitor typed can reach GA4.
// Run without a browser: the pure modules are imported as is, the wiring is read from the sources.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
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
  assert.match(html, /gtag\('config','G-AB12CD34EF'\)/);
  assert.throws(() => ga4HeadHtml('G-x"y'), /PUBLIC_GA4_ID/);
});

test('BaseLayout renders the GA4 head only from ga4HeadHtml(PUBLIC_GA4_ID), and no other source loads Google', () => {
  const layout = read('src/layouts/BaseLayout.astro');
  assert.match(layout, /ga4HeadHtml\(resolveGa4Id\(import\.meta\.env\.PUBLIC_GA4_ID\)\)/);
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
  const calls = [...client.matchAll(/trackConversion\(([^;]*?)\);/gs)].map((m) => m[1].replace(/\s+/g, ' ').trim());
  assert.ok(calls.length >= 5, `positive control: ${calls.length} calls found`);
  for (const args of calls) {
    assert.match(args, /^(conversion|'[a-z_]+'), \{ (form_id: (formId|'(quote-form|contact-form)')|link_location: linkLocation\(link\)) \},?$/, args);
  }
  assert.match(read('src/pages/lien-he.astro'), /<form [^>]*method="POST"[^>]*id="contact-form"/);
  assert.match(dialog, /<form method="POST"[^>]*id="quote-form"/);
  // Success is reported only from the endpoint's answer, never from the click.
  assert.match(client, /if \(!accepted\) \{[\s\S]*?form\.submit\(\);[\s\S]*?return;[\s\S]*?\}\s*trackConversion\('generate_lead'/);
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
