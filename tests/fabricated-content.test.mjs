// Fabricated claims are gone from the page sources (the SSR /lien-he included, which the static
// output scan cannot see). Acceptance: reports/fable-acceptance-dot2.md B10.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { POLICY_ALLOWED_SENTENCES, findFabricated } from './helpers/fabricated-content.mjs';
import { readableSources } from './dist/dist-helpers.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));

// Sentences that were on the site at a260dd09: every one must be caught.
const CAUGHT = [
  'Gỗ thật 100%, bảo hành 5 năm, giao hàng miễn phí toàn quốc.',
  'Bảo hành 5 năm, hỗ trợ bảo trì trọn đời',
  'Với hơn 10 năm kinh nghiệm, chúng tôi cam kết',
  'Gỗ tự nhiên 100%, không ván công nghiệp',
  'Miễn phí vận chuyển toàn quốc, lắp đặt tận nơi',
  'Tư vấn 24/7',
  'Hàng nghìn khách hàng đã tin tưởng và hài lòng với sản phẩm của chúng tôi',
  'Liên hệ ngay để nhận tư vấn miễn phí!',
  'Nội thất phong cách Bắc Âu - Chất lượng cao, giá tốt. Giao hàng miễn phí toàn quốc.',
  'Đánh giá từ khách hàng',
  'Ghế Eames Classic',
  '69 đường 39 Van Phuc City, Hiệp Bình Phước, Thủ Đức, TP.HCM',
  '8:00 - 21:00 (T2 - CN)',
  'GIAO HÀNG MIỄN PHÍ',
  'Bảo Hành 5 Năm',
  'Giao hàng miễn phí'.normalize('NFD'),
];

// Real copy on the new site: none may be caught.
const CLEAN = [
  'Giá từ 155.000 đ',
  'Liên hệ đặt hàng',
  'Chúng tôi sẵn sàng hỗ trợ bạn',
  'Màu lạ (cam, xanh, trắng, hồng)',
  'Bàn ghế cafe Minh Phúc',
  'class="text-walnut-700 bg-walnut-800"',
];

test('matcher catches every fabricated sentence that was on the site, in any case or normal form', () => {
  for (const sentence of CAUGHT) assert.notDeepEqual(findFabricated(sentence), [], sentence);
});

test('matcher leaves real copy alone', () => {
  for (const sentence of CLEAN) assert.deepEqual(findFabricated(sentence), [], sentence);
});

// The owner-confirmed sentence (tests/fixtures/policy-allowed-sentences.txt) passes as a whole
// sentence unit only; any other warranty length or wording around it, in the same unit, is caught.
test('matcher lets the approved "Bảo hành 1 năm." through and nothing near it', () => {
  for (const sentence of ['Bảo hành 1 năm.', 'BẢO HÀNH 1 NĂM', '<li>Bảo hành 1 năm.</li>', 'description="Bảo hành 1 năm."', 'Kho mở cửa 8h–20h. Tư vấn 8h-21h.']) {
    assert.deepEqual(findFabricated(sentence), [], sentence);
  }
  for (const sentence of [
    'Bảo hành 5 năm.', 'bảo hành 10 năm', 'Bảo hành 2 năm.', 'Bảo hành trọn đời', 'Bảo hành 1 năm, hỏng thì đổi mới trong 7 ngày.',
    'Bảo hành 1 năm rưỡi.', 'Bảo hành 1 năm. Bảo hành 5 năm.', 'Bảo hành 1 năm, hỏng thì đổi.',
    'Không bảo hành 1 năm.', 'Hết bảo hành 1 năm.', 'Chưa bảo hành 1 năm.', 'Sản phẩm này không được bảo hành 1 năm.',
    '<p>Không bảo hành 1 năm.</p>', '<p>Hết bảo hành 1 năm.</p>', '<p>Chưa bảo hành 1 năm.</p>', '<p>Sản phẩm này không được bảo hành 1 năm.</p>',
    'description="Không bảo hành 1 năm."', 'Bảo hành 1 năm.\nKhông bảo hành 1 năm.',
  ]) {
    assert.notDeepEqual(findFabricated(sentence), [], sentence);
  }
});

// The confirmed warehouse and advice hours ("Kho mở cửa 8h–20h.", "Tư vấn 8h–21h.") and the same
// hours written as a label or bare range are not the fabricated "8:00 - 21:00 (T2 - CN)" and pass
// on their own, en dash or hyphen; the fabricated forms stay caught, also next to real hours.
test('matcher leaves the confirmed hours alone and still catches the fabricated ones', () => {
  for (const sentence of [
    'Kho mở cửa 8h–20h.', 'Tư vấn 8h–21h.', 'Kho mở cửa 8h-20h.', 'Tư vấn 8h-21h',
    'Giờ kho: 8h–20h', 'Giờ tư vấn: 8h–21h', 'Giờ kho: 8h-20h', 'Giờ tư vấn: 8h-21h',
    '8h–20h', '8h–21h', '8h-20h', '8h-21h',
  ]) {
    assert.deepEqual(findFabricated(sentence), [], sentence);
  }
  for (const sentence of [
    '8:00 - 21:00 (T2 - CN)', 'Tư vấn 24/7', 'Giờ kho: 8:00–20:00', 'Tư vấn 8h–21h (T2 - CN)', 'Tư vấn 8h–21h, 24/7.',
    'Kho mở cửa 8h–20h.\nTư vấn 24/7',
  ]) {
    assert.notDeepEqual(findFabricated(sentence), [], sentence);
  }
});

test('every allowlist sentence is clean, alone and as the whole-site scan reads a page', () => {
  for (const sentence of POLICY_ALLOWED_SENTENCES) assert.deepEqual(findFabricated(sentence), [], sentence);
  const items = POLICY_ALLOWED_SENTENCES.map((s) => `<li>${s}</li>`).join('');
  const html = `<html><head><meta name="description" content="${POLICY_ALLOWED_SENTENCES.join(' ')}"></head>` +
    `<body><ul>${items}</ul><p>Giờ kho: 8h–20h</p><p>Giờ tư vấn: 8h-21h</p></body></html>`;
  assert.deepEqual(findFabricated(readableSources(parse(html))), []);
  assert.deepEqual(findFabricated(readableSources(parse(html.replace('</ul>', '</ul><p>8:00 - 21:00 (T2 - CN)</p>')))), ['8:00']);
});

// The negated "Không bảo hành 1 năm." split by markup or layout: a line break, an inline tag (nested,
// any case), <br>, a no-break space as entity. Normalized (sentenceUnits) it is one unit, not the
// allowlist sentence, and caught. The old cut (normalize: false) let every one of them through: it
// split "Không" off at the line break or tag bracket, or left the entity between the words.
const SPLIT_NEGATIONS = [
  'Không bảo hành <strong>1 năm.</strong>',
  'Không <span>bảo hành 1 năm.</span>',
  'Không bảo hành <strong><em>1 năm.</em></strong>',
  'Không bảo hành <STRONG><Em class="x">1 năm.</Em></STRONG>',
  'Không<br>bảo hành 1 năm.', 'Không<br/>bảo hành 1 năm.', 'Không<br />bảo hành 1 năm.',
  'Không\nbảo hành 1 năm.', 'Không\r\nbảo hành 1 năm.',
  'Không bảo hành&nbsp;1 năm.', 'Không bảo hành 1&nbsp;năm.', 'Không bảo hành&#160;1 năm.', 'Không bảo hành&#xA0;1 năm.',
  '<p>Không\n  <strong>bảo hành</strong>&nbsp;1 năm.</p>',
  '<li>Không\n<a href="/">bảo hành 1 năm.</a></li>',
];

test('a negation split by a line break, a tag, <br> or an entity is one unit and caught', () => {
  for (const sentence of SPLIT_NEGATIONS) {
    assert.notDeepEqual(findFabricated(sentence), [], `chuẩn hoá phải bắt: ${JSON.stringify(sentence)}`);
    assert.deepEqual(findFabricated(sentence, { normalize: false }), [], `đường tách cũ phải lọt: ${JSON.stringify(sentence)}`);
  }
});

test('the allowlist sentence split only by markup or layout is still the allowlist sentence', () => {
  for (const sentence of [
    'Bảo hành&nbsp;1 năm.', 'Bảo hành 1&#160;năm.', 'Bảo hành\n1 năm.', 'Bảo hành\r\n1 năm.', 'Bảo hành<br>1 năm.',
    '<p>Bảo hành 1 năm.</p>', '<li>\n  Bảo hành 1 năm.\n</li>', '<p><strong>Bảo hành</strong> 1 năm.</p>',
    '<ul><li>Bảo hành 1 năm.</li><li>Đổi mới trong 7 ngày.</li></ul>', '<meta name="description" content="Bảo hành 1 năm.">',
  ]) {
    assert.deepEqual(findFabricated(sentence), [], JSON.stringify(sentence));
  }
});

// Page sources. src/lib/catalog is excluded on purpose: its normalizer must name the supplier
// tokens ("Sao chép", "caming") it strips.
const SCANNED = ['src/pages', 'src/components', 'src/layouts', 'src/lib/seo', 'src/lib/navigation.ts', 'src/lib/utils.ts'];

function files(rel) {
  const abs = path.join(REPO, rel);
  if (statSync(abs).isFile()) return [rel];
  return readdirSync(abs, { withFileTypes: true }).flatMap((e) => files(path.join(rel, e.name)));
}

// Contents of <script> and <template> elements of a source file, scanned as blocks of their own:
// sentenceUnits drops those elements (not visible text of a page), but a client script can still
// show its strings (a validation message).
const embedded = (source) => [...source.matchAll(/<(script|template)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)].map((m) => m[2]);

test('page sources carry no fabricated claim', () => {
  const scanned = SCANNED.flatMap(files);
  assert.ok(scanned.some((f) => f.endsWith('lien-he.astro')), 'positive control: the SSR contact page is scanned');
  const scan = (source) => findFabricated([source, ...embedded(source)]);
  assert.deepEqual(scan('<p>Liên hệ</p><script>el.textContent = "Tư vấn miễn phí";</script>'), ['miễn phí'], 'positive control: script strings are scanned');
  const hits = scanned.flatMap((f) => scan(readFileSync(path.join(REPO, f), 'utf8')).map((m) => `${f}: ${m}`));
  assert.deepEqual(hits, []);
});
