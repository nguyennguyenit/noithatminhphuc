// Security headers the Worker adds to on-demand responses (src/lib/http/security-headers.ts):
// same names and values as the static site-wide rule, never overriding a route's own value.
// TODO: read public/_headers instead of vercel.json once the static headers move there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SECURITY_HEADERS, withSecurityHeaders } from '../src/lib/http/security-headers.ts';

const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

test('the constants equal the site-wide /(.*) header rule of the static config', () => {
  const rule = vercel.headers.find((h) => h.source === '/(.*)');
  assert.ok(rule, 'site-wide rule present');
  assert.deepEqual(SECURITY_HEADERS.map(([k, v]) => ({ key: k, value: v })), rule.headers);
});

test('adds every header to a response that has none', () => {
  const res = withSecurityHeaders(new Response('ok', { headers: { 'content-type': 'text/plain' } }));
  for (const [k, v] of SECURITY_HEADERS) assert.equal(res.headers.get(k), v, k);
  assert.equal(res.headers.get('content-type'), 'text/plain');
});

test("keeps a route's own value", () => {
  const res = withSecurityHeaders(new Response('ok', { headers: { 'X-Frame-Options': 'SAMEORIGIN' } }));
  assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});

test('immutable headers (Response.redirect): copied, status and Location kept', () => {
  const original = Response.redirect('https://www.noithatminhphuc.com/', 301);
  assert.throws(() => original.headers.set('x-test', '1'), 'positive control: headers are immutable');
  const res = withSecurityHeaders(original);
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://www.noithatminhphuc.com/');
  for (const [k, v] of SECURITY_HEADERS) assert.equal(res.headers.get(k), v, k);
});
