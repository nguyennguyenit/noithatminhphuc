// vercel.json `redirects` (the way back to Vercel) send every URL where public/_redirects sends it on
// Cloudflare. How Vercel matches a source: tests/helpers/vercel-rules.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locationFor } from './helpers/cloudflare-rules.mjs';
import { vercelLocation, vercelRedirects } from './helpers/vercel-rules.mjs';
// The old outdoor category: no longer a page (the shop sells no outdoor furniture).
const OUTDOOR = 'ban-ghe-ngoai-troi';

const redirects = vercelRedirects();

test('every vercel.json redirect is a 301 in Vercel syntax (no Cloudflare splat)', () => {
  for (const r of redirects) {
    assert.equal(r.statusCode, 301, r.source);
    assert.ok(!r.source.includes('*') || /:\w+\*/.test(r.source), `${r.source}: bare * is Cloudflare syntax`);
  }
});

test('vercel.json redirects land where public/_redirects does', () => {
  const paths = [
    '/sitemap.xml', '/sitemap-index.xml', '/sitemap-0.xml', '/robots.txt', '/catalog-public.json', '/build-info.json', '/images/logo.png',
    '/', '/lien-he', '/lien-he/', '/api/pos-webhook', '/api/rebuild-cron/', '/blog/xu-huong-noi-that-bac-au-2024',
    '/san-pham/ghe', '/san-pham/ghe/', '/san-pham/tat-ca', '/san-pham/tat-ca/', '/studio', '/studio/', '/studio/desk/structure', `/san-pham/${OUTDOOR}`, `/san-pham/${OUTDOOR}/`, `/san-pham/${OUTDOOR}/ban-ghe-cnc`, `/san-pham/${OUTDOOR}/ban-ghe-cnc/`,
  ];
  for (const p of ['/san-pham/', '/bo-suu-tap/', '/cong-trinh/', '/theo-kieu-quan/', '/blog/', '/chinh-sach-giao-hang/', '/chinh-sach-bao-hanh/', '/san-pham/ghe-cafe/', '/san-pham/ghe-xep/', '/san-pham/ghe-cafe/ghe-camping/']) {
    paths.push(p, p.slice(0, -1));
  }
  for (const p of paths) assert.equal(vercelLocation(p), locationFor(p), p);
  for (const p of [`/san-pham/${OUTDOOR}`, `/san-pham/${OUTDOOR}/`, `/san-pham/${OUTDOOR}/ban-ghe-cnc/`]) assert.equal(vercelLocation(p), '/san-pham/', `${p}: the removed outdoor category`);
  assert.equal(vercelLocation('/blog'), '/blog/', 'positive control');
});
