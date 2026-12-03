// Fabricated claims are gone from the page sources (the SSR /lien-he included, which the static
// output scan cannot see). Acceptance: reports/fable-acceptance-dot2.md B10.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { FABRICATED_PATTERNS, POLICY_ALLOWED_SENTENCES, findFabricated } from './helpers/fabricated-content.mjs';
import { readableSources } from './dist/dist-helpers.mjs';
import { isJsonLdType, jsonLdStrings } from './helpers/json-ld-copy.mjs';
import { ALLOWED_WARRANTY_FORMS, BLOCK_SEPARATORS, PREFIXES, SEPARATORS } from './fixtures/sentence-separators.mjs';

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
  // A name="value" pair outside a tag is text, not an attribute: `description="Bảo hành 1 năm."` is a
  // unit of its own, not the allowlist sentence, and is caught (see the list below).
  for (const sentence of ['Bảo hành 1 năm.', 'BẢO HÀNH 1 NĂM', '<li>Bảo hành 1 năm.</li>', '<meta name="description" content="Bảo hành 1 năm.">', 'Kho mở cửa 8h–20h. Tư vấn 8h-21h.']) {
    assert.deepEqual(findFabricated(sentence), [], sentence);
  }
  for (const sentence of [
    'Bảo hành 5 năm.', 'bảo hành 10 năm', 'Bảo hành 2 năm.', 'Bảo hành trọn đời', 'Bảo hành 1 năm, hỏng thì đổi mới trong 7 ngày.',
    'Bảo hành 1 năm rưỡi.', 'Bảo hành 1 năm. Bảo hành 5 năm.', 'Bảo hành 1 năm, hỏng thì đổi.',
    // Only a trailing "." is dropped before comparing: a question or exclamation is another statement.
    'Bảo hành 1 năm?', 'Bảo hành 1 năm!', 'Bảo hành 1 năm,', 'Bảo hành 1 năm:', 'Bảo hành 1 năm;', 'Bảo hành 1 năm.!?;:,',
    'Không bảo hành 1 năm.', 'Hết bảo hành 1 năm.', 'Chưa bảo hành 1 năm.', 'Sản phẩm này không được bảo hành 1 năm.',
    '<p>Không bảo hành 1 năm.</p>', '<p>Hết bảo hành 1 năm.</p>', '<p>Chưa bảo hành 1 năm.</p>', '<p>Sản phẩm này không được bảo hành 1 năm.</p>',
    'description="Không bảo hành 1 năm."', 'description="Bảo hành 1 năm."', '<p title="Không bảo hành 1 năm.">x</p>', 'Bảo hành 1 năm.\nKhông bảo hành 1 năm.',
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
// any case), <br>, a no-break space as entity. Read by sentenceUnits it is one unit, not the allowlist
// sentence, and caught. That the old cut let them through: tests/legacy-leaks.test.mjs.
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
  }
});

test('the allowlist sentence split only by markup or layout is still the allowlist sentence', () => {
  for (const sentence of [
    'Bảo hành 1 năm', 'Bảo hành 1 năm..', 'Bảo hành 1 năm. ', 'Bảo hành&nbsp;1 năm.', 'Bảo hành 1&#160;năm.', 'Bảo hành\n1 năm.', 'Bảo hành\r\n1 năm.', 'Bảo hành<br>1 năm.',
    '<p>Bảo hành 1 năm.</p>', '<li>\n  Bảo hành 1 năm.\n</li>', '<p><strong>Bảo hành</strong> 1 năm.</p>',
    '<ul><li>Bảo hành 1 năm.</li><li>Đổi mới trong 7 ngày.</li></ul>', '<meta name="description" content="Bảo hành 1 năm.">',
    ...ALLOWED_WARRANTY_FORMS,
    '<meta name="description" content="B&#7843;o h&agrave;nh 1 n&#259;m.">',
  ]) {
    assert.deepEqual(findFabricated(sentence), [], JSON.stringify(sentence));
  }
  // Text that only looks like markup is text: the parser does not read it a second time.
  assert.deepEqual(findFabricated('Bảo hành 1 năm. 2 &lt; 3'), []);
  assert.deepEqual(findFabricated('&lt;!-- Miễn phí --&gt;'), ['Miễn phí']);
  assert.deepEqual(findFabricated('&lt;b&gt;Không&lt;/b&gt; Bảo hành 1 năm.'), ['Bảo hành 1 năm']);
});

// Property: every allowlist sentence a fabricated pattern matches, behind every qualifier, with every
// non-block separator between them (tests/fixtures/sentence-separators.mjs), is caught.
const MATCHED_ALLOWED = POLICY_ALLOWED_SENTENCES.filter((s) => FABRICATED_PATTERNS.some((re) => re.test(s)));

test('an allowlist sentence behind a qualifier is caught, whatever separates them', () => {
  assert.ok(MATCHED_ALLOWED.includes('Bảo hành 1 năm.'), 'positive control: the pattern-matched allowlist sentences are found');
  for (const sentence of MATCHED_ALLOWED) {
    for (const prefix of PREFIXES) {
      for (const [name, join] of Object.entries(SEPARATORS)) {
        const html = join(prefix, sentence);
        assert.notDeepEqual(findFabricated(html), [], `${name}: ${JSON.stringify(html)}`);
        assert.notDeepEqual(findFabricated(`<ul><li>${html}</li></ul>`), [], `${name} in <li>: ${JSON.stringify(html)}`);
      }
    }
  }
});

// A block element between the qualifier and the sentence is a sentence boundary by design (headings,
// list items, paragraphs are separate statements): the allowlist sentence is its own unit and exempt.
// The policy guard still reports the orphan qualifier (tests/policy-guard.test.mjs).
test('a block element between the qualifier and the allowlist sentence is a boundary', () => {
  for (const prefix of PREFIXES) {
    for (const [name, join] of Object.entries(BLOCK_SEPARATORS)) {
      assert.deepEqual(findFabricated(join(prefix, 'Bảo hành 1 năm.')), [], name);
    }
  }
});

// Matching runs on NFKC: fullwidth and compatibility forms of a claim are caught. An allowlist sentence
// is exempt only as written (NFC), so its fullwidth form is caught as well.
test('fullwidth and compatibility forms are caught', () => {
  for (const s of ['Ｂảo hành ５ năm.', 'Tư vấn ２４/７', 'Ｍｉễｎ ｐｈí', 'Tư vấn ²⁴/₇', 'Ｂảo hành １ năm.']) {
    assert.notDeepEqual(findFabricated(s), [], s);
  }
  assert.deepEqual(findFabricated('Hết… Kho mở cửa 8h–20h. Tư vấn 8h–21h.'), []);
});

// Plain-text blocks (a JSON-LD string, a meta value) are never read as markup.
test('a plain-text block keeps comments, tags and references as written', () => {
  assert.notDeepEqual(findFabricated([{ text: 'Mô tả. <!-- Miễn phí giao hàng toàn quốc --> Bảo hành 1 năm.' }]), []);
  assert.notDeepEqual(findFabricated([{ text: '<script>Miễn phí toàn quốc</script>' }]), []);
  assert.deepEqual(findFabricated([{ text: 'Bảo hành 1 năm.' }, { text: 'Đổi mới trong 7 ngày.' }]), []);
  // References are not decoded in plain text: written that way it is not the allowlist sentence.
  assert.deepEqual(findFabricated([{ text: 'B&#7843;o h&agrave;nh 1 n&#259;m.' }]), []);
  assert.notDeepEqual(findFabricated([{ text: 'Bảo hành 1 năm. Miễn\u200b phí' }]), []);
});

// JSON-LD as the whole-site scan reads it (readableSources): every string at any depth, @graph and
// @value included, whatever the case or parameters of the script type; addresses (@id, url, sameAs,
// image) only when they are a URL or IRI.
const F = 'Miễn phí giao hàng toàn quốc';
const ld = (type, data) => parse(`<html><head><script type="${type}">${JSON.stringify(data)}</script></head><body><p>Liên hệ</p></body></html>`);
const LD_CAUGHT = [
  ['application/ld+json', { '@type': 'Product', keywords: [F] }],
  ['application/ld+json', { '@type': 'Product', offers: [{ seller: { name: F } }] }],
  ['application/ld+json', { '@graph': [{ description: F }] }],
  ['application/ld+json', { description: { '@value': F } }],
  ['application/ld+json', { '@id': F }],
  ['application/ld+json', { sameAs: ['https://x.vn/', F] }],
  ['application/ld+json', { image: { '@type': 'ImageObject', url: 'https://x.vn/a.png', caption: F } }],
  ['APPLICATION/LD+JSON', { description: F }],
  [' application/ld+json ; charset=utf-8', { description: F }],
];

test('readableSources reads every JSON-LD string, whatever the script type case or parameters', () => {
  for (const [type, data] of LD_CAUGHT) {
    assert.deepEqual(findFabricated(readableSources(ld(type, data))), ['Miễn phí', 'toàn quốc'], `${type} ${JSON.stringify(data)}`);
  }
  assert.deepEqual(findFabricated(readableSources(ld('application/json', { description: F }))), [], 'not JSON-LD: not read');
});

test('jsonLdStrings leaves out keywords and URL/IRI addresses only', () => {
  assert.deepEqual(jsonLdStrings({
    '@context': 'https://schema.org', '@type': ['Organization', 'Store'], '@id': '#org', url: '/lien-he/',
    sameAs: ['https://zalo.me/0799169486', 'http://x.vn'], image: 'https://x.vn/a.png', name: 'Minh Phúc',
    '@graph': [{ '@id': 'Câu trong @id', url: 'không phải URL', description: { '@value': '/bắt đầu bằng gạch chéo' } }],
  }), ['Minh Phúc', 'Câu trong @id', 'không phải URL', '/bắt đầu bằng gạch chéo']);
  for (const t of ['application/ld+json', 'Application/LD+JSON', ' application/ld+json;profile=x']) assert.ok(isJsonLdType(t), t);
  for (const t of [undefined, '', 'application/json', 'text/javascript', 'application/ld+json-x']) assert.ok(!isJsonLdType(t), String(t));
});

// Page sources. src/lib/catalog is excluded on purpose: its normalizer must name the supplier
// tokens ("Sao chép", "caming") it strips.
const SCANNED = ['src/pages', 'src/components', 'src/layouts', 'src/lib/seo', 'src/lib/navigation.ts', 'src/lib/utils.ts'];

function files(rel) {
  const abs = path.join(REPO, rel);
  if (statSync(abs).isFile()) return [rel];
  return readdirSync(abs, { withFileTypes: true }).flatMap((e) => files(path.join(rel, e.name)));
}

// A source file (.astro, .ts) is not valid HTML: Astro's `<script … />` or a `<` in TypeScript makes an
// HTML parser swallow the rest of the file. So each file is scanned twice and the hits are united:
//   plain: the whole file as plain text ({ text }), nothing parsed away (script strings included);
//   html:  the whole file as HTML, for claims split by references or inline tags.
const scanPlain = (source) => findFabricated([{ text: source }]);
const scanHtml = (source) => findFabricated(source);
const scan = (source) => [...new Set([...scanPlain(source), ...scanHtml(source)])];

test('page sources carry no fabricated claim', () => {
  const scanned = SCANNED.flatMap(files);
  assert.ok(scanned.some((f) => f.endsWith('lien-he.astro')), 'positive control: the SSR contact page is scanned');
  // Positive controls: each way catches what the other misses.
  const afterSelfClosing = '<script src="x" />\n<p>Tư vấn miễn phí</p>';
  assert.deepEqual(scanHtml(afterSelfClosing), [], 'the parser swallows the rest of the file');
  assert.deepEqual(scan(afterSelfClosing), ['miễn phí'], 'positive control: text after an Astro self-closing script is scanned');
  const byReference = '<p>Tư vấn mi&#7877;n ph&iacute;</p>';
  assert.deepEqual(scanPlain(byReference), [], 'plain text does not decode references');
  assert.deepEqual(scan(byReference), ['miễn phí'], 'positive control: a claim written with references is scanned');
  assert.deepEqual(scan('<p>Liên hệ</p><script>el.textContent = "Tư vấn miễn phí";</script>'), ['miễn phí'], 'positive control: script strings are scanned');
  const hits = scanned.flatMap((f) => scan(readFileSync(path.join(REPO, f), 'utf8')).map((m) => `${f}: ${m}`));
  assert.deepEqual(hits, []);
});
