// /llms.txt in the static output (llmstxt.org format: H1, blockquote, H2 sections of links): every
// link reaches an indexable page of the build or one of the two workshop maps; every fact is the
// data's own text (policy claims from src/data/shop-policy.json, workshops and contact from
// src/config/site.ts); no removed outdoor category, no price, no showroom beyond the confirmed
// "Không có showroom.", never the other phone number. Run: pnpm build && pnpm test:dist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ALLOWED_MAP_URLS, findForbiddenPhone } from '../helpers/forbidden-contact.mjs';
import { redirectFor } from '../helpers/cloudflare-rules.mjs';
import * as site from '../../src/config/site.ts';
import { REPO, SITE, assertFreshBuild, existsInOutput, page, readStatic, staticFiles } from './dist-helpers.mjs';

assertFreshBuild();

const read = () => {
  assert.ok(staticFiles().includes('llms.txt'), 'dist/llms.txt is built');
  return readStatic('llms.txt');
};
const links = (text) => [...text.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)].map((m) => ({ label: m[1], url: m[2] }));
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const sitemapUrls = () => locs(readStatic('sitemap-index.xml')).flatMap((u) => locs(readStatic(new URL(u).pathname.slice(1))));

test('llms.txt follows the llmstxt.org layout: H1 site name, blockquote summary with the canonical URL, H2 sections', () => {
  const text = read();
  const lines = text.split('\n');
  assert.equal(lines[0], '# Nội Thất Minh Phúc');
  assert.equal(lines.filter((l) => /^# /.test(l)).length, 1, 'one H1');
  const quote = lines.find((l) => l.startsWith('> '));
  assert.equal(quote, `> ${site.siteSummary} Website: ${SITE}/`);
  const footer = page('index.html').querySelector('footer').text;
  assert.ok(footer.includes(site.siteSummary), 'the summary is the line the footer shows');
  assert.deepEqual(lines.filter((l) => l.startsWith('## ')), ['## Danh mục sản phẩm', '## Chính sách', '## Xưởng', '## Liên hệ']);
  assert.equal(redirectFor('/llms.txt'), null, 'no redirect rule intercepts /llms.txt');
});

test('every link in llms.txt is an indexable page of the build (in the sitemap) or a workshop map', () => {
  const found = links(read());
  assert.ok(found.length >= 10, `links: ${found.length}`);
  const sitemap = sitemapUrls();
  for (const { url } of found) {
    if (ALLOWED_MAP_URLS.includes(url)) continue;
    assert.ok(url.startsWith(`${SITE}/`), `${url}: on the site`);
    const p = new URL(url).pathname;
    assert.ok(p === '/lien-he/' || existsInOutput(p), `${url}: no page in the build`);
    assert.equal(redirectFor(p), null, `${url}: redirects`);
    assert.ok(sitemap.includes(url), `${url}: not in the sitemap (not indexable)`);
  }
  const categoryLinks = found.filter((l) => /\/san-pham\/[^/]+\/$/.test(l.url)).map((l) => l.url).sort();
  const indexableCategories = sitemap.filter((u) => /\/san-pham\/[^/]+\/$/.test(u)).sort();
  assert.deepEqual(categoryLinks, indexableCategories, 'exactly the indexable categories and the ghế xếp cafe landing');
  assert.deepEqual(found.filter((l) => ALLOWED_MAP_URLS.includes(l.url)).map((l) => l.url), ALLOWED_MAP_URLS);
});

test('every fact in llms.txt is the data\'s own text; no outdoor, price, showroom claim or other phone number', () => {
  const text = read();
  const policy = JSON.parse(readFileSync(path.join(REPO, 'src/data/shop-policy.json'), 'utf8'));
  for (const [topic, pageData] of Object.entries(policy.pages)) {
    const line = text.split('\n').find((l) => l.startsWith(`- [${pageData.title}](${SITE}/chinh-sach-${topic}/): `));
    assert.ok(line, `policy line for ${topic}`);
    assert.equal(line.slice(line.indexOf('): ') + 3), pageData.claims.map((id) => policy.claims[id].text).join(' '), topic);
  }
  assert.equal(site.workshops.length, 2);
  for (const w of site.workshops) {
    assert.ok(text.includes(`- ${w.name}: ${site.workshopAddress(w)}. Hotline: ${site.contact.hotline}. [Google Maps](${w.mapUrl})`), w.name);
  }
  assert.ok(text.includes(`Đường 1A, Vĩnh Lộc B, Bình Chánh, Hồ Chí Minh`) && text.includes('Đường liên thôn, Phượng Dực, Phú Xuyên, Hà Nội'));
  assert.ok(text.includes(`hotline / Zalo ${site.contact.hotline}, email ${site.contact.email}`));
  assert.deepEqual(findForbiddenPhone(text), []);
  assert.doesNotMatch(text, /ngoai-troi|ngoài trời/iu);
  // The confirmed claims are quoted as they are ("Một giá cho mọi đơn, không có giá sỉ.", "Không có
  // showroom."); nothing else may speak of prices or a showroom.
  const outsideClaims = Object.values(policy.claims).reduce((t, c) => t.split(c.text).join(' '), text);
  assert.doesNotMatch(outsideClaims, /\d{1,3}(\.\d{3})+\s*(đ|₫|vnđ)|giá (từ|rẻ|sỉ|tốt|chỉ)|showroom|phòng trưng bày/iu, 'no price or showroom outside the quoted claims');
  assert.doesNotMatch(text, /\/blog\//, 'no blog posts');
});
