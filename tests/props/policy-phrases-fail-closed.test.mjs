// Policy and service-commitment wording (bảo hành, bảo trì, giao hàng, đổi trả, giờ mở cửa, ...;
// tests/helpers/policy-phrases.mjs) has one place: src/data/shop-policy.json, the single source of
// truth, shown on a page only through <Claim> (or the policy page template). The guard is fail-closed:
// - src: no file but the JSON contains such wording, in any sentence (the blog matcher and blog
//   drafts excepted: tests/helpers/src-scan.mjs);
// - a page: such wording outside a [data-claim] element whose whole text is claimText(id) (or a
//   [data-policy-title] element showing the policy page's title) is reported by claimSurfaceReport,
//   the check tests/dist/claims-everywhere.test.mjs runs on every built page.
// The bug this was written for: "Hỗ trợ bảo trì" was hard-coded next to the warranty claim (service
// band, WhyChooseUs, contact FAQ) at 55e88542, a commitment the shop never confirmed; the earlier
// checks read only [data-claim] text and "bảo hành" + a digit, so it passed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import raw from '../../src/data/shop-policy.json' with { type: 'json' };
import { claimSurfaceReport, POLICY_TITLES } from '../helpers/claim-surfaces.mjs';
import { POLICY_PHRASES, POLICY_WORDING_SOURCE_PATHS, policyPhrasesIn } from '../helpers/policy-phrases.mjs';
import { propertyOptions } from '../helpers/fast-check-options.mjs';
import { scannedSrcFiles, srcFiles as allSrcFiles } from '../helpers/src-scan.mjs';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));
const CLAIMS = Object.fromEntries(Object.entries(raw.claims).map(([id, c]) => [id, c.text]));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const srcFiles = allSrcFiles(SRC);
// Every scanned file but the exact POLICY_WORDING_SOURCE_PATHS and blog drafts (draft: true, or no
// flag), as the blog collection reads them; a published post is scanned (tests/helpers/src-scan.mjs).
const scanned = await scannedSrcFiles(SRC, /\.(astro|ts|mts|js|mjs|json|md|mdx|html|css)$/);

test('src: no policy or service-commitment wording outside src/data/shop-policy.json', () => {
  assert.ok(srcFiles.includes('data/shop-policy.json') && scanned.includes('config/site.ts') && scanned.includes('components/home/WhyChooseUsSection.astro'), 'positive control: the scan reads src');
  // content-gate.ts arrived with #15; on older trees it is absent. When present it must be skipped
  // (it is a matcher and would otherwise fail this test on its own topic list).
  if (srcFiles.includes('lib/blog/content-gate.ts')) {
    assert.ok(POLICY_WORDING_SOURCE_PATHS.has('lib/blog/content-gate.ts'), 'content-gate.ts must be a skipped wording source');
  }
  const hits = [];
  for (const rel of scanned) {
    readFileSync(path.join(SRC, rel), 'utf8').split('\n').forEach((line, i) => {
      for (const { phrase } of policyPhrasesIn(line)) hits.push(`src/${rel}:${i + 1}: ${phrase}: ${line.trim()}`);
    });
  }
  assert.deepEqual(hits, []);
});

test('the vocabulary covers every confirmed claim sentence (each is policy wording only <Claim> may show)', () => {
  for (const [id, text] of Object.entries(CLAIMS)) assert.notDeepEqual(policyPhrasesIn(text), [], `${id}: ${text}`);
  for (const [topic, title] of Object.entries(POLICY_TITLES)) assert.notDeepEqual(policyPhrasesIn(title), [], `${topic}: ${title}`);
});

test('the vocabulary leaves the site\'s other copy alone', () => {
  for (const s of ['Gọi tư vấn', 'Báo giá qua Zalo', 'Gửi mẫu và số lượng', 'Giá từ 155.000 đ', 'Mẫu dành cho quán', 'Nhận báo giá cho quán', 'Trà sữa, sữa chua', 'Ghế nhựa, ghế lò xo, ghế inox, bàn trà chanh: dễ lau, dễ xếp chồng.', 'Câu hỏi thường gặp', '0799 169 486']) {
    assert.deepEqual(policyPhrasesIn(s), [], s);
  }
  // Case, diacritics and normal form do not hide a phrase.
  for (const s of ['Hỗ trợ bảo trì', 'BẢO HÀNH', 'bao hanh', 'Giao hàng'.normalize('NFD'), 'Đổi trả', 'Giờ mở cửa', 'Mở cửa 8h - 22h', 'Tư vấn 24/7', 'Freeship']) {
    assert.notDeepEqual(policyPhrasesIn(s), [], s);
  }
});

// Pages: claims placed in header/main/footer exactly as <Claim> renders them, plus plain copy.
const PLAIN = ['Mẫu dành cho quán', 'Gửi mẫu và số lượng', 'Gọi tư vấn', 'Báo giá qua Zalo'];
const ids = Object.keys(CLAIMS);
const arbPage = fc.record({
  placed: fc.array(fc.record({ id: fc.constantFrom(...ids), scope: fc.constantFrom('header', 'main', 'footer'), tag: fc.constantFrom('span', 'p', 'li') }), { minLength: 1, maxLength: 6 }),
  plain: fc.array(fc.constantFrom(...PLAIN), { maxLength: 4 }),
  titles: fc.subarray(Object.keys(POLICY_TITLES)),
});
// The ways policy wording gets onto a page beside the claims.
const arbPhrase = fc.constantFrom('Hỗ trợ bảo trì', 'Hỗ trợ bảo trì trong thời gian bảo hành.', 'Liên hệ hotline nếu cần hỗ trợ bảo trì.', 'Giao hàng tận nơi', 'Đổi trả miễn phí', 'Giờ mở cửa 8:00–22:00', ...Object.values(CLAIMS), ...Object.values(POLICY_TITLES));
const INJECT = ['sibling', 'inside-claim', 'wrapped-title', 'split'];

function render({ placed, plain, titles }, inject) {
  const parts = { header: [], main: [], footer: [] };
  placed.forEach((p, i) => {
    let text = esc(CLAIMS[p.id]);
    if (inject?.how === 'inside-claim' && inject.at === i) text += ` ${esc(inject.phrase)}`;
    const el = `<${p.tag} data-claim="${p.id}" class="font-semibold">${text}</${p.tag}>`;
    const sub = inject?.how === 'sibling' && inject.at === i ? `<span class="text-ink-muted">${esc(inject.phrase)}</span>` : '';
    parts[p.scope].push(`<div>${p.tag === 'li' ? `<ul>${el}</ul>` : el}${sub}</div>`);
  });
  plain.forEach((s) => parts.main.push(`<p>${esc(s)}</p>`));
  titles.forEach((t) => parts.footer.push(`<a href="/chinh-sach-${t}/" data-policy-title="${t}">${esc(POLICY_TITLES[t])}</a>`));
  if (inject?.how === 'wrapped-title') parts.footer.push(`<a data-policy-title="bao-hanh">${esc(POLICY_TITLES['bao-hanh'])} ${esc(inject.phrase)}</a>`);
  if (inject?.how === 'split') parts.main.push('<p>Hỗ trợ bảo <b>trì</b></p>');
  const body = ['header', 'main', 'footer'].map((s) => `<${s}>${parts[s].join('')}</${s}>`).join('');
  return `<!doctype html><html><head><title>Chính sách bảo hành | X</title><script>const s = "giao hàng";</script></head><body>${body}<script>window.x = "bảo trì";</script></body></html>`;
}

test('a page whose policy wording is only in exact claims and policy titles is clean; any other policy wording is reported', (t) => {
  const arbCase = arbPage.chain((page) => fc.record({
    page: fc.constant(page),
    inject: fc.record({ how: fc.constantFrom(...INJECT), at: fc.nat({ max: page.placed.length - 1 }), phrase: arbPhrase }),
  }));
  // The bug as it was on the home page: the warranty claim, then "Hỗ trợ bảo trì" under it.
  const home = { placed: [{ id: 'warranty', scope: 'main', tag: 'span' }], plain: [], titles: ['bao-hanh'] };
  const examples = [[{ page: home, inject: { how: 'sibling', at: 0, phrase: 'Hỗ trợ bảo trì' } }], [{ page: home, inject: { how: 'sibling', at: 0, phrase: 'Hỗ trợ bảo trì trong thời gian bảo hành.' } }]];
  fc.assert(fc.property(arbCase, ({ page, inject }) => {
    const good = claimSurfaceReport(render(page), CLAIMS);
    assert.deepEqual(good.problems, []);
    assert.equal(good.found.length, page.placed.length, 'positive control: every claim was read');
    const bad = claimSurfaceReport(render(page, inject), CLAIMS);
    assert.ok(bad.problems.some((p) => p.startsWith('policy text outside a claim: ')), `${inject.how} ${JSON.stringify(inject.phrase)} not reported: ${JSON.stringify(bad.problems)}`);
  }), propertyOptions(t, { examples }));
});

test('every phrase of the vocabulary is reported when written outside a claim', () => {
  for (const [phrase] of POLICY_PHRASES) {
    const sample = { 'bảo hành': 'bảo hành', 'bảo trì / bảo dưỡng': 'bảo dưỡng', 'giao hàng / giao tận nơi': 'giao tận nơi', 'vận chuyển / ship': 'vận chuyển', 'đổi trả / đổi mới / hoàn tiền': 'hoàn tiền', 'giờ mở cửa / làm việc': 'giờ làm việc', 'khung giờ': '8h-17h', 'lắp sẵn / lắp đặt / lắp ráp': 'lắp ráp', 'kiểm hàng': 'kiểm hàng', 'thanh toán / COD': 'COD', 'đặt cọc': 'đặt cọc', 'giá sỉ / một giá': 'giá sỉ', showroom: 'Showroom', 'miễn phí': 'miễn phí' }[phrase];
    assert.ok(sample, `no sample for ${phrase}`);
    const { problems } = claimSurfaceReport(`<body><p>Quán: ${sample}</p></body>`, CLAIMS);
    assert.ok(problems.some((p) => p.includes(`: ${phrase} in `)), `${phrase}: ${JSON.stringify(problems)}`);
  }
});

test('a [data-policy-title] must show exactly a policy page title; a claim copied outside <Claim> is reported', () => {
  const page = (inner) => claimSurfaceReport(`<body>${inner}</body>`, CLAIMS).problems;
  assert.deepEqual(page('<a data-policy-title="bao-hanh">Chính sách bảo hành</a>'), []);
  assert.ok(page('<a data-policy-title="bao-tri">Chính sách bảo trì</a>').some((p) => p.includes('unknown policy topic')));
  assert.ok(page('<a data-policy-title="giao-hang">Chính sách giao hàng nhanh</a>').some((p) => p.includes('!= title')));
  assert.ok(page('<p>Bảo hành 1 năm.</p>').some((p) => p.startsWith('policy text outside a claim: bảo hành')));
  assert.deepEqual(page('<p><span data-claim="warranty">Bảo hành 1 năm.</span></p>'), []);
});

test('the maintenance wording stands only as the maintenanceAfterWarranty claim, exactly claimText(id)', () => {
  const page = (inner) => claimSurfaceReport(`<body><main>${inner}</main></body>`, CLAIMS).problems;
  const warranty = '<span data-claim="warranty">Bảo hành 1 năm.</span>';
  const maintenance = CLAIMS.maintenanceAfterWarranty;
  assert.match(maintenance, /bảo trì/, 'positive control: the claim is maintenance wording');
  // The surfaces as rendered: the warranty claim, the maintenance claim under it (service band,
  // WhyChooseUs) or after it (FAQ answer).
  assert.deepEqual(page(`<li><span>${warranty}<span data-claim="maintenanceAfterWarranty">${maintenance}</span></span></li>`), []);
  assert.deepEqual(page(`<p>${warranty} <span data-claim="maintenanceAfterWarranty">${maintenance}</span></p>`), []);
  // The same sentence hard-coded, the line ea1171a removed, a shortened or extended claim, or the
  // owner's whole sentence inside the warranty claim: each is reported.
  assert.ok(page(`<p>${warranty}<span>${maintenance}</span></p>`).some((p) => p.startsWith('policy text outside a claim: bảo trì')));
  assert.ok(page(`<p>${warranty}<span>Hỗ trợ bảo trì</span></p>`).some((p) => p.startsWith('policy text outside a claim: bảo trì')));
  assert.ok(page('<span data-claim="maintenanceAfterWarranty">Hỗ trợ bảo trì.</span>').some((p) => p.includes('!= claim')));
  assert.ok(page(`<span data-claim="maintenanceAfterWarranty">${maintenance.replace(/\.$/, ' miễn phí.')}</span>`).some((p) => p.includes('!= claim')));
  assert.ok(page(`<span data-claim="warranty">Bảo hành 1 năm và ${maintenance}</span>`).some((p) => p.includes('!= claim')));
});
