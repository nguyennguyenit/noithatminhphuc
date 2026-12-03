// Run: pnpm test  (node --test, no extra dependencies; Node >= 22.18 strips TS types natively)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leadEndpointFor, resolveLeadEndpoint } from '../src/lib/lead-endpoint.ts';

test('production accepts an https endpoint', () => {
  assert.equal(resolveLeadEndpoint(' https://formspree.io/f/abc ', { isDev: false }), 'https://formspree.io/f/abc');
});

test('production rejects a plain http endpoint on a public host', () => {
  assert.equal(resolveLeadEndpoint('http://formspree.io/f/abc', { isDev: false }), null);
});

test('production still accepts http on loopback hosts (local mock / verification harness)', () => {
  assert.equal(resolveLeadEndpoint('http://127.0.0.1:4378/f/verify', { isDev: false }), 'http://127.0.0.1:4378/f/verify');
  assert.equal(resolveLeadEndpoint('http://localhost:4378/f/verify', { isDev: false }), 'http://localhost:4378/f/verify');
  assert.equal(resolveLeadEndpoint('http://[::1]:4378/f/verify', { isDev: false }), 'http://[::1]:4378/f/verify');
});

test('development accepts http on any host', () => {
  assert.equal(resolveLeadEndpoint('http://example.test/f/abc', { isDev: true }), 'http://example.test/f/abc');
});

test('missing, scheme-less, bare id or non-http(s) values are treated as not configured', () => {
  for (const raw of [undefined, '', '   ', 'abc123', 'formspree.io/f/abc', 'ftp://formspree.io/f/abc', 'mailto:a@b.c']) {
    assert.equal(resolveLeadEndpoint(raw, { isDev: false }), null, String(raw));
    assert.equal(resolveLeadEndpoint(raw, { isDev: true }), null, String(raw));
  }
});

// leadEndpointFor (what getLeadEndpoint uses with process.env and the build value): /lien-he renders in the Worker, so the runtime
// variable must count even when the build had none.
test('runtime variable alone (build had none) enables the form', () => {
  assert.equal(leadEndpointFor({ FORMSPREE_ENDPOINT: 'https://formspree.io/f/run' }, undefined, { isDev: false }), 'https://formspree.io/f/run');
});

test('runtime variable wins over the build value; build value is the fallback', () => {
  assert.equal(leadEndpointFor({ FORMSPREE_ENDPOINT: 'https://formspree.io/f/run' }, 'https://formspree.io/f/build', { isDev: false }), 'https://formspree.io/f/run');
  assert.equal(leadEndpointFor({}, 'https://formspree.io/f/build', { isDev: false }), 'https://formspree.io/f/build');
});

test('empty or blank runtime variable falls back to the build value', () => {
  for (const blank of ['', '   ']) {
    assert.equal(leadEndpointFor({ FORMSPREE_ENDPOINT: blank }, 'https://formspree.io/f/build', { isDev: false }), 'https://formspree.io/f/build', JSON.stringify(blank));
  }
});

test('neither runtime nor build value: null (form disabled)', () => {
  assert.equal(leadEndpointFor({}, undefined, { isDev: false }), null);
});
