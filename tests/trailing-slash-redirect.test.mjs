// The Worker's trailing-slash redirect (src/lib/http/trailing-slash-redirect.ts, used by
// src/middleware.ts): the slash-less URL of an on-demand page goes to its canonical form in one
// 301, query string kept; endpoints, files and canonical URLs are left alone. The built Worker's
// answers are checked in tests/dist/dist-url-hygiene.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trailingSlashLocation } from '../src/lib/http/trailing-slash-redirect.ts';

const at = (pathAndQuery) => trailingSlashLocation(new URL(pathAndQuery, 'https://www.noithatminhphuc.com'));

test('a slash-less page path gets the slash, its query string kept', () => {
  assert.equal(at('/lien-he'), '/lien-he/');
  assert.equal(at('/lien-he?utm_source=facebook&x=1'), '/lien-he/?utm_source=facebook&x=1');
});

test('a canonical path is not redirected, with or without a query string', () => {
  assert.equal(at('/lien-he/'), null);
  assert.equal(at('/lien-he/?x=1'), null);
  assert.equal(at('/'), null);
});

test('the /api/* endpoints are never redirected', () => {
  for (const p of ['/api', '/api/pos-webhook', '/api/rebuild-cron', '/api/freshness-cron?x=1']) assert.equal(at(p), null, p);
  assert.equal(at('/apis'), '/apis/', 'positive control: only the /api segment is exempt');
});

test('a file path (a dot in its last segment) is never redirected', () => {
  for (const p of ['/robots.txt', '/sitemap-index.xml', '/images/logo.png', '/build-info.json']) assert.equal(at(p), null, p);
});

test('a path starting with "//" is never a Location (it would name another host)', () => {
  assert.equal(trailingSlashLocation(new URL('https://www.noithatminhphuc.com//evil.example')), null);
});
