// The sentence-unit normalization shared by the copy gates (tests/helpers/sentence-units.mjs): where
// a sentence is cut, and where it is not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sentenceUnits } from './helpers/sentence-units.mjs';

test('block tags and . ! ? … cut; inline tags, <br>, line breaks, entities, dashes and colons do not', () => {
  const html = '<h2>Chính sách</h2><p>Không\r\n<STRONG><em>bảo</em></STRONG> hành&nbsp;1&#xA0;năm. Đổi: 7 ngày - 8h–20h! Hết…  Còn?</p>' +
    '<ul><li>Một</li><li>Hai<br/>ba</li></ul>Ba &amp; bốn';
  assert.deepEqual(sentenceUnits(html).text, [
    'Chính sách', 'Không bảo hành 1 năm.', 'Đổi: 7 ngày - 8h–20h!', 'Hết…', 'Còn?', 'Một', 'Hai ba', 'Ba & bốn',
  ]);
});

test('comments, script, style, svg and template are dropped; attribute values are units of their own', () => {
  const html = '<!-- Bảo hành 5 năm --><script type="application/ld+json">{"a":"x"}</script><style>p{}</style>' +
    '<svg viewBox="0 0 1 1"><path d="M0 0"/></svg><template><p>Ẩn</p></template><script is:inline src="/a.js" />' +
    '<meta name="description" content="Bảo hành 1 năm. Đổi mới trong 7 ngày.">' +
    '<a href="/lien-he" title="Gọi &amp; nhắn">Không <img alt="Ảnh"> bảo hành 1 năm.</a>';
  assert.deepEqual(sentenceUnits(html), {
    text: ['Không bảo hành 1 năm.'],
    attributes: ['description', 'Bảo hành 1 năm.', 'Đổi mới trong 7 ngày.', '/lien-he', 'Gọi & nhắn', 'Ảnh'],
  });
});

test('a name="value" pair outside a tag is an attribute unit; array elements are separate blocks', () => {
  assert.deepEqual(sentenceUnits('description="Không bảo hành 1 năm."'), { text: [], attributes: ['Không bảo hành 1 năm.'] });
  assert.deepEqual(sentenceUnits(['Không', 'bảo hành 1 năm.']).text, ['Không', 'bảo hành 1 năm.']);
  assert.deepEqual(sentenceUnits('for (let i = 0; i<n; i++) x = a < b;').text, ['for (let i = 0; i<n; i++) x = a < b;']);
});
