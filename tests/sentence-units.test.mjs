// The sentence-unit normalization shared by the copy gates (tests/helpers/sentence-units.mjs): where
// a sentence is cut, and where it is not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlUnits, normalizeText, plainUnits, sentenceUnitContexts, sentenceUnits } from './helpers/sentence-units.mjs';

test('block elements and . ! ? … cut; inline elements, <br>, line breaks, references, dashes and colons do not', () => {
  const html = '<h2>Chính sách</h2><p>Không\r\n<STRONG><em>bảo</em></STRONG> hành&nbsp;1&#xA0;năm. Đổi: 7 ngày - 8h–20h! Hết…  Còn?</p>' +
    '<ul><li>Một</li><li>Hai<br/>ba</li></ul>Ba &amp; bốn';
  assert.deepEqual(sentenceUnits(html).text, [
    'Chính sách', 'Không bảo hành 1 năm.', 'Đổi: 7 ngày - 8h–20h!', 'Hết…', 'Còn?', 'Một', 'Hai ba', 'Ba & bốn',
  ]);
});

test('comments, script, style, plain template and svg non-text content leave nothing; every attribute value is a unit', () => {
  const html = '<!-- Bảo hành 5 năm --><script type="application/ld+json">{"a":"x"}</script><style>p{}</style>' +
    '<svg viewBox="0 0 1 1"><title>Ẩn</title><desc>Ẩn</desc><path d="M0 0"/></svg><template><p title="Mẫu">Ẩn</p></template>' +
    '<meta name="description" content="Bảo hành 1 năm. Đổi mới trong 7 ngày.">' +
    '<a href="/lien-he" title="Gọi &amp; nhắn">Không <img alt="Ảnh"> bảo hành 1 năm.</a>';
  assert.deepEqual(sentenceUnits(html), {
    text: ['Không Ảnh bảo hành 1 năm.'],
    attributes: ['application/ld+json', '0 0 1 1', 'M0 0', 'Mẫu', 'description', 'Bảo hành 1 năm.', 'Đổi mới trong 7 ngày.', '/lien-he', 'Gọi & nhắn', 'Ảnh'],
  });
  // A skipped element is not a boundary either: the words on both sides join.
  for (const between of ['<!-- x -->', '<svg><title>y</title><g> y </g></svg>', '<script>y</script>', '<style>y</style>', '<template>y</template>']) {
    assert.deepEqual(htmlUnits(`Miễn${between}phí`).text, ['Miễnphí'], between);
  }
});

// Only the fixed block list cuts. Form controls, <title>, <noscript>, unknown and custom elements are
// inline: a qualifier wrapped in one of them stays in the sentence after it.
test('only BLOCK_ELEMENTS cut; every other element is inline', () => {
  for (const tag of ['label', 'button', 'option', 'select', 'textarea', 'title', 'noscript', 'span', 'x-note', 'foo', 'details', 'summary', 'caption']) {
    assert.deepEqual(htmlUnits(`<${tag}>Không</${tag}> bảo hành 1 năm.`).text, ['Không bảo hành 1 năm.'], tag);
  }
  for (const tag of ['p', 'div', 'li', 'section', 'article', 'blockquote', 'td', 'th', 'pre', 'form', 'fieldset', 'h3', 'dd']) {
    assert.deepEqual(htmlUnits(`<${tag}>Không</${tag}> bảo hành 1 năm.`).text, ['Không', 'bảo hành 1 năm.'], tag);
  }
  assert.deepEqual(htmlUnits('Không<hr>bảo hành').text, ['Không', 'bảo hành']);
  // Table cells outside a table are kept (fragment parsing), and cut. Text directly inside <tr> is not
  // in the row for the parser (spec), so it is not cut off by it.
  assert.deepEqual(htmlUnits('<td>Một</td><td>Hai</td>').text, ['Một', 'Hai']);
  assert.deepEqual(htmlUnits('<table><tr><td>Không</td><td>bảo hành</td></tr></table>').text, ['Không', 'bảo hành']);
});

test('the parser decodes every reference; text that looks like markup stays text', () => {
  assert.deepEqual(htmlUnits('B&#7843;o h&agrave;nh 1 n&#259;m. Chuy&ecirc;n&NegativeThinSpace;gia&Tab;C&ograve;n&NewLine;h&agrave;ng').text,
    ['Bảo hành 1 năm.', 'Chuyêngia Còn hàng']);
  assert.deepEqual(htmlUnits('&lt;p&gt;Không&lt;/p&gt; Bảo hành 1 năm. 2 &lt; 3').text, ['<p>Không</p> Bảo hành 1 năm.', '2 < 3']);
  assert.deepEqual(htmlUnits('&lt;!-- Miễn phí --&gt;').text, ['<!-- Miễn phí -->']);
  // Names that exist on Object.prototype are not references.
  assert.deepEqual(htmlUnits('a &constructor; &toString; &__proto__; &hasOwnProperty;').text, ['a &constructor; &toString; &__proto__; &hasOwnProperty;']);
  // A private-use character, also written as a reference, is dropped, never a boundary.
  assert.deepEqual(htmlUnits('Không&#57344;Bảo hành 1 năm. Không\uE000Bảo').text, ['KhôngBảo hành 1 năm.', 'KhôngBảo']);
});

// <svg> is inline. Only rendered svg text is read: <text>, <tspan>, <textPath>, and <foreignObject>
// content as HTML. A declarative shadow root (<template shadowrootmode>) is shown, so read; a plain
// <template> is not.
const RENDERED = [
  ['<svg><text x="0" y="10">Miễn phí giao hàng toàn quốc</text></svg>', ['Miễn phí giao hàng toàn quốc']],
  ['<svg><foreignObject><p>Một</p><p>Hai</p></foreignObject></svg>', ['Một', 'Hai']],
  ['<svg><text>Không </text></svg>Bảo hành 1 năm.', ['Không Bảo hành 1 năm.']],
  ['<p>Không <svg><g><text>bảo <tspan>hành</tspan> <textPath href="#p">1 năm.</textPath></text></g></svg></p>', ['Không bảo hành 1 năm.']],
  ['Không<svg><title>t</title><desc>d</desc><metadata>m</metadata><style>s</style><script>x</script>\n <g> g </g></svg>Bảo', ['KhôngBảo']],
  ['<svg><text>Miễn<title>x</title> phí</text></svg>', ['Miễn phí']],
  ['<div><template shadowrootmode="open">Miễn phí giao hàng toàn quốc</template></div>', ['Miễn phí giao hàng toàn quốc']],
  ['<div><template shadowrootmode="open"><span>Không </span><slot></slot></template>Bảo hành 1 năm.</div>', ['Không Bảo hành 1 năm.']],
  ['<div><template shadowroot="closed"><p>Miễn phí</p></template></div>', ['Miễn phí']],
  ['<div><template>Miễn phí</template>Liên hệ</div>', ['Liên hệ']],
];

test('rendered svg text and declarative shadow roots are read; the rest of svg and plain templates are not', () => {
  for (const [html, want] of RENDERED) assert.deepEqual(htmlUnits(html).text, want, html);
});

test('normalizeText: NFC, invisible characters dropped, every spacing or control character one space', () => {
  for (const c of ['\u200b', '\u200c', '\u200d', '\u200e', '\u200f', '\u034f', '\u2060', '\u00ad', '\ufeff', '\uFE0F', '\uE000', '\u{E0041}', '\u{F0000}']) {
    assert.equal(normalizeText(`Miễ${c}n`), 'Miễn', `U+${c.codePointAt(0).toString(16)}`);
  }
  for (const c of ['\n', '\r\n', '\t', '\u0085', '\u2028', '\u2029', '\u00a0', '\u2002', '\u200a', '\u3000', '\u0007', '\u000b']) {
    assert.equal(normalizeText(` Miễn${c}${c}phí `), 'Miễn phí', JSON.stringify(c));
  }
  // Characters drawn as an empty cell are a space, not dropped.
  for (const c of ['\u2800', '\u115F', '\u1160', '\u3164', '\uFFA0', '\u180E', '\uFFFC']) {
    assert.equal(normalizeText(`Miễn${c}phí`), 'Miễn phí', `U+${c.codePointAt(0).toString(16)}`);
  }
  assert.equal(normalizeText('Miễn phí'.normalize('NFD')), 'Miễn phí');
});

test('plain text is never read as markup; arrays are separate blocks', () => {
  assert.deepEqual(plainUnits('Mô tả. <!-- Miễn phí giao hàng toàn quốc --> Bảo hành 1 năm.'),
    ['Mô tả.', '<!-- Miễn phí giao hàng toàn quốc --> Bảo hành 1 năm.']);
  assert.deepEqual(plainUnits('<script>Miễn phí toàn quốc</script>'), ['<script>Miễn phí toàn quốc</script>']);
  assert.deepEqual(plainUnits('B&#7843;o &amp; Miễn\u200b\nphí'), ['B&#7843;o &amp; Miễn phí']);
  assert.deepEqual(sentenceUnits(['<p>Không</p>', { text: '<b>Miễn</b> phí' }, 'bảo hành 1 năm.']), {
    text: ['Không', '<b>Miễn</b> phí', 'bảo hành 1 năm.'],
    attributes: [],
  });
  // A name="value" pair outside any tag is plain text in HTML too.
  assert.deepEqual(sentenceUnits('description="Không bảo hành 1 năm."'), { text: ['description="Không bảo hành 1 năm."'], attributes: [] });
});

// Metadata for the gates that look at neighbouring units: the segment each unit was cut from, and one
// context per HTML block's text, per attribute value and per plain-text block. sentenceUnits is the
// same units without it. Rendered attribute values (img alt here) are also read in place (rule 6).
test('sentenceUnitContexts: segment and contexts; sentenceUnits drops them', () => {
  const html = '<h2>Chính <em>sách</em></h2><p>Bảo hành 1 năm. Không</p><table><tr><th>A</th><td>B</td></tr></table>' +
    '<details><summary>Tóm</summary> tắt</details><img alt="Một. Hai" title="Ba">';
  const u = (text, segment) => ({ text, segment });
  const contexts = sentenceUnitContexts([html, { text: 'Bốn. Năm' }]);
  assert.deepEqual(contexts, {
    text: [
      [u('Chính sách', 1), u('Bảo hành 1 năm.', 3), u('Không', 3), u('A', 7), u('B', 9), u('Tóm tắt Một.', 12), u('Hai', 12)],
      [u('Bốn.', 0), u('Năm', 0)],
    ],
    attributes: [[u('Một.', 0), u('Hai', 0)], [u('Ba', 0)]],
  });
  assert.deepEqual(sentenceUnits([html, { text: 'Bốn. Năm' }]), {
    text: contexts.text.flat().map((x) => x.text),
    attributes: contexts.attributes.flat().map((x) => x.text),
  });
});

// Rule 6: alt of img/area/input[type=image], value and placeholder of a non-hidden input, read in
// place with a space on each side, inside the block around the element; still attribute units too.
test('rendered attribute values are inline text at the element position', () => {
  assert.deepEqual(htmlUnits('<p>Không<img alt="bảo hành">1 năm.</p><p>x</p>'), {
    text: ['Không bảo hành 1 năm.', 'x'], attributes: ['bảo hành'],
  });
  for (const [html, want] of [
    ['<p><input value="Miễn" readonly>phí</p>', ['Miễn phí']],
    ['<p><input type="text" placeholder="Tên">bạn</p>', ['Tên bạn']],
    ['<p><input type="submit" value="Gửi" placeholder="x">đi</p>', ['Gửi x đi']],
    ['<p><input type="image" alt="Gửi" value="v">đi</p>', ['Gửi v đi']],
    ['<p>A<map><area alt="B"></map>C</p>', ['A B C']],
    ['<p>A<input type="HIDDEN" value="B">C</p>', ['AC']],
    // Not trimmed (enumerated attribute): " hidden " is an invalid type, read as text, so shown.
    ['<p>A<input type=" hidden " value="B">C</p>', ['A B C']],
    ['<p>A<img src="x">C</p>', ['AC']],
    ['<p>A<button value="B">C</button></p>', ['AC']],
    ['<p>A<template><img alt="B"></template>C</p>', ['AC']],
    ['<p>A<svg><image alt="B"/></svg>C</p>', ['AC']],
  ]) assert.deepEqual(htmlUnits(html).text, want, html);
});
