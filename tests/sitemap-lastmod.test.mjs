// Sitemap lastmod (src/lib/seo/sitemap-lastmod.ts, used by astro.config.mjs): only the content date
// a page states (a blog post's updatedAt, else publishedAt, written by BaseDocument as article:
// metas); a page with none gets no lastmod, never the build date. The built sitemap is checked in
// tests/dist/dist-url-hygiene.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { contentLastmod } from '../src/lib/seo/sitemap-lastmod.ts';

const head = (...metas) => `<html><head>${metas.join('')}</head><body></body></html>`;
const published = '<meta property="article:published_time" content="2026-12-01T00:00:00.000Z">';
const modified = '<meta property="article:modified_time" content="2026-12-05T00:00:00.000Z">';

test('the modified date wins over the published date', () => {
  assert.equal(contentLastmod(head(published, modified)), '2026-12-05T00:00:00.000Z');
  assert.equal(contentLastmod(head(modified, published)), '2026-12-05T00:00:00.000Z');
});

test('the published date when the page states no modified date', () => {
  assert.equal(contentLastmod(head(published)), '2026-12-01T00:00:00.000Z');
});

test('no lastmod for a page that states no content date, or an invalid one', () => {
  assert.equal(contentLastmod(head('<meta property="og:type" content="website">')), undefined);
  assert.equal(contentLastmod(head('<meta property="article:published_time" content="soon">')), undefined);
});

test('the layout writes the metas the way contentLastmod reads them', () => {
  const layout = readFileSync(new URL('../src/layouts/BaseDocument.astro', import.meta.url), 'utf8');
  assert.match(layout, /<meta property="article:published_time" content=\{publishedTime\} \/>/);
  assert.match(layout, /<meta property="article:modified_time" content=\{modifiedTime\} \/>/);
});
