// Content gate of published blog posts (src/lib/blog/content-gate.ts): placeholders, the shared
// findFabricated matcher and the blog policy topics, read from the post's rendered HTML;
// exemptions only from the shared allowlist (POLICY_ALLOWED_SENTENCES of
// tests/helpers/fabricated-content.mjs, added by PR #4), whole sentence units only.
// Markdown cases are rendered with the build's own pipeline (helpers/render-markdown.mjs), so each
// source-level case is checked on the HTML a build would produce.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fab from './helpers/fabricated-content.mjs';
import { readFixture } from './helpers/blog-fixtures.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import { BLOG_POLICY_TOPICS, checkPostContent, htmlBlocks } from '../src/lib/blog/content-gate.ts';

const FILE = 'src/content/blog/x.md';
const gateHtml = (html, options, frontmatter = [], source) => checkPostContent({ file: FILE, html, frontmatter, source }, fab, options);
/** The gate on a Markdown body rendered as the build does, with the same Markdown as the post source. */
const gate = async (markdown, options) => gateHtml(await renderMarkdown(markdown), options, [], markdown);
const rules = async (markdown, options) => (await gate(markdown, options)).map((i) => i.rule);
/** Asserts each Markdown body fails with `rule`. */
async function blocks(rule, bodies, options) {
  for (const body of bodies) assert.ok((await rules(body, options)).includes(rule), `${rule}: ${JSON.stringify(body)}`);
}

test('a placeholder fails in any case or spacing, in the body or the frontmatter', async () => {
  await blocks('placeholder', ['Phí giao: [CẦN XÁC NHẬN: phí].', 'Phí [cần xác nhận] nhé.', 'Giá [ Cần  Xác Nhận ].', '[CAN XAC NHAN: ảnh]']);
  assert.equal((await rules('Hai chỗ [CẦN XÁC NHẬN: a] và [CẦN XÁC NHẬN: b].')).filter((r) => r === 'placeholder').length, 2);
  const issues = gateHtml('<p>Sạch.</p>', undefined, ['Tiêu đề [CẦN XÁC NHẬN: tên]']);
  assert.deepEqual(issues.map((i) => [i.file, i.rule, i.match]), [[FILE, 'placeholder', '[CẦN XÁC NHẬN: tên]']]);
});

const FORBIDDEN = {
  cod: ['Có COD toàn bộ đơn.', 'Thanh toán khi nhận hàng.'],
  'dat-coc': ['Đặt cọc 30% khi chốt đơn.'],
  'kiem-hang': ['Được kiểm hàng trước khi trả tiền.', 'Đồng kiểm với shipper.'],
  'doi-tra': ['Đổi trả trong 7 ngày.', 'Lỗi thì đổi mới.'],
  'bao-hanh': ['Bảo hành 1 năm.', 'Bảo hành 12 tháng.', 'Bảo hành 2 năm.', 'Bảo hành bao lâu?'],
  showroom: ['Ghé showroom để ngồi thử.', 'Không có showroom.'],
  'giao-lap': ['Giao lắp tận quán.', 'Giao & lắp trong ngày.', 'Lắp đặt tại chỗ cho quán.'],
  'gia-si': ['Có giá sỉ cho quán.', 'Giá sỉ từ 10 ghế.'],
};

test('every blog policy topic fails on this base, in the body or inside Markdown markup', async () => {
  assert.deepEqual(Object.keys(FORBIDDEN).sort(), BLOG_POLICY_TOPICS.map((t) => t.topic).sort());
  for (const [topic, sentences] of Object.entries(FORBIDDEN)) {
    for (const s of sentences) {
      const exempt = (fab.POLICY_ALLOWED_SENTENCES ?? []).some((a) => fab.normalizeSentence(a) === fab.normalizeSentence(s));
      if (exempt) continue; // an allowlisted sentence (from PR #4 on) is the one way through
      await blocks(`policy:${topic}`, [s, `- **${s}**`, `## ${s}`, `| A |\n|---|\n| ${s} |`]);
    }
  }
});

test('claims of the shared matcher fail too (no forked pattern list)', async () => {
  for (const s of ['Tư vấn miễn phí cho mọi quán.', 'Thương hiệu số 1 toàn quốc.', 'Mở cửa T2 - CN.']) {
    assert.ok(fab.findFabricated(s).length > 0, `positive control: ${s}`);
  }
  await blocks('fabricated', ['Tư vấn miễn phí cho mọi quán.', 'Thương hiệu số 1 toàn quốc.', 'Mở cửa T2 - CN.', 'Tư vấn miễn\u200bphí.', 'Tư vấn <em>miễn</em> phí.']);
});

test('the shared allowlist decides confirmed facts: empty before PR #4, so "Bảo hành 1 năm." fails; listed sentences pass after', async () => {
  if (fab.POLICY_ALLOWED_SENTENCES === undefined) {
    // The shared matcher accepts the confirmed "1 năm" on pages; the blog topic still blocks it.
    await blocks('policy:bao-hanh', ['Bảo hành 1 năm.']);
    await blocks('policy:showroom', ['Không có showroom.']);
  } else {
    for (const s of fab.POLICY_ALLOWED_SENTENCES) assert.deepEqual(await gate(s), [], s);
  }
});

test('an injected allowlist exempts the exact sentence only, never a negated or extended one', async () => {
  const allowedSentences = ['Bảo hành 1 năm.', 'Không có showroom.', 'Hàng lắp sẵn.'];
  for (const s of ['Bảo hành 1 năm.', 'bảo hành  1 năm', '- **Bảo hành 1 năm.**', 'Không có showroom.', 'Hàng lắp sẵn.', 'Bảo hành&nbsp;1 năm.']) {
    assert.deepEqual(await gate(s, { allowedSentences }), [], s);
  }
  for (const s of ['Không bảo hành 1 năm.', 'Bảo hành 1 năm cho khung, 2 năm cho nệm.', 'Shop không có showroom.', 'Không có showroom ở TP.HCM.']) {
    assert.notDeepEqual(await gate(s, { allowedSentences }), [], s);
  }
  assert.deepEqual(await gate('Hàng lắp sẵn. Bảo hành 1 năm. Nhắn Zalo 0799169486.', { allowedSentences }), [], 'each sentence unit is checked on its own');
  // A block boundary is a sentence boundary: the allowlisted sentence after a heading stays exempt.
  assert.deepEqual(await gate('## Chọn bàn\n\nBảo hành 1 năm.', { allowedSentences }), []);
  assert.deepEqual(await gate('Hàng lắp sẵn\n\nBảo hành&nbsp;1 năm.', { allowedSentences }), []);
});

test('ordinary advice passes; the published fixture passes', async () => {
  for (const s of ['Bàn cao 75 cm đi với ghế ngồi cao 45 cm.', 'Nhắn Zalo 0799169486 với mẫu và số lượng.', 'Bàn ghế không cần tự lắp.', 'Mẫu "Lá" -- bền... rẻ.']) {
    assert.deepEqual(await gate(s), [], s);
  }
  const { frontmatter, body } = readFixture('bai-mau-kiem-thu.md');
  const fm = [frontmatter.title, frontmatter.seoTitle, frontmatter.description, ...frontmatter.faq.flatMap((f) => [f.q, f.a])];
  assert.deepEqual(gateHtml(await renderMarkdown(body), undefined, fm), []);
});

test('blocks of rendered HTML: one per block element, nested blocks apart, inline markup joined, hidden content skipped', async () => {
  const html = await renderMarkdown('## Tiêu đề\n\n- **Hàng lắp sẵn.** Xem [ghế](/san-pham/ghe-cafe/).\n\n  Đoạn hai.\n- Mục\n\n> Trích\n\n| Mẫu | Giá |\n|---|---|\n| [Bàn](/x/) | 88.000 |\n\nshow<span>room</span> a<br>b <script>x</script><!-- c -->');
  assert.deepEqual(htmlBlocks(html).map((b) => b.replace(/\s+/g, ' ').trim()), [
    'Tiêu đề', 'Hàng lắp sẵn. Xem ghế.', 'Đoạn hai.', 'Mục', 'Trích', 'Mẫu', 'Giá', 'Bàn', '88.000', 'showroom a b',
  ]);
  assert.deepEqual(htmlBlocks('<ul><li>Đặt<ul><li>cọc</li></ul></li></ul><pre><code><span>a</span>&amp;b</code></pre>'), ['Đặt', 'cọc', 'a&b']);
});

// The cases of the round-2 review: each must fail with the rule given, on the rendered HTML.
test('line breaks, entities and U+2028/U+2029 inside a sentence do not split it', async () => {
  await blocks('policy:dat-coc', ['Đặt\ncọc 30%.', 'Đặt\r\ncọc 30%.', 'Đặt&nbsp;cọc 30%.', 'Đặt\u2028cọc 30%.', 'Đặt\u2029cọc 30%.', 'Đặt\tcọc 30%.', 'Đặt\u202fcọc 30%.', 'Đặt cọc 30%.'.normalize('NFD'), '&#272;&#7863;t c&#7885;c 30%.', '- **Đặt\n  cọc** 30%.', '> Đặt\n> cọc 30%.']);
  await blocks('policy:showroom', ['Shop có show&#114;oom.', 'Shop có show&#x72;oom.', 'Shop có show&#X72;oom.']);
  await blocks('placeholder', ['[CẦN XÁC\nNHẬN: phí]', 'Phí [CẦN\nXÁC NHẬN: phí].', '[CẦN&nbsp;XÁC NHẬN: phí]', '[C&#7846;N XÁC NHẬN: phí]', '[**CẦN XÁC NHẬN**: phí]', '- [CẦN XÁC\n  NHẬN]']);
});

test('a placeholder cut across paragraphs, list items or table cells fails, even cut mid-word', async () => {
  const table = (row) => `${row}\n|---|---|\n| a | b |`;
  await blocks('placeholder', [
    '[CẦN XÁC\n\nNHẬN: phí giao hàng]', '[CẦN XÁ\n\nC NHẬN: phí]', 'Phí [CẦN\n\nXÁC\n\nNHẬN]',
    '- [CẦN XÁC\n- NHẬN: phí]', '- [CẦN X\n- ÁC NHẬN: phí]', '1. [CẦN XÁC N\n2. HẬN: phí]',
    table('| [CẦN XÁC | NHẬN: phí] |'), table('| [CẦN XÁ | C NHẬN: phí] |'), '| [CẦN XÁC | NHẬN: phí] |',
    '## [CẦN XÁC\n\nNHẬN]', '> [CẦN XÁC\n\nNHẬN: phí]', '[CAN XAC\n\nNHAN: phí]', '- [CAN XA\n- C NHAN]',
    '[CẦN XÁ\n\n<em>C</em> NHẬN]', '[CẦN XÁ\n\nC\u200b NHẬN]', '[CẦN XÁ&#10;\n\nC&nbsp;NHẬN]',
  ]);
  // Across frontmatter strings and the body.
  assert.deepEqual(gateHtml('<p>NHẬN: tên]</p>', undefined, ['Tiêu đề [CẦN XÁC']).map((i) => [i.rule, i.match]), [['placeholder', '[cầnxácnhận']]);
  // Text the reader is not shown is still in the post file: comments and attributes, read from the source.
  await blocks('placeholder', ['Ảnh.\n\n<!-- [CẦN XÁC NHẬN: ảnh] -->', '<img src="/a.jpg" alt="[CẦN XÁC NHẬN: ảnh]" width="1" height="1">']);
  assert.deepEqual(gateHtml('<p>Ảnh.</p>', undefined, [], '---\ntitle: T\n---\n\nẢnh <!-- [CẦN XÁC\n\nNHẬN] -->\n').map((i) => i.rule), ['placeholder']);
  assert.deepEqual(gateHtml('<p>Ảnh.</p>', undefined, [], '---\ntitle: "[CẦN XÁC NHẬN]"\n---\n\nẢnh.\n'), [], 'the YAML frontmatter is left out of the source: its strings are the frontmatter blocks');
});

test('a negation in the same paragraph is one sentence, never exempted by the allowlisted sentence it contains', async () => {
  const allowedSentences = ['Bảo hành 1 năm.'];
  assert.deepEqual(await gate('Bảo hành 1 năm.', { allowedSentences }), [], 'positive control: the allowlisted sentence alone passes');
  await blocks('policy:bao-hanh', [
    'Không\nBảo hành 1 năm.', 'Không&#10;&#10;Bảo hành 1 năm.', 'Không&NewLine;&NewLine;Bảo hành 1 năm.',
    'Không\u2028\u2029Bảo hành 1 năm.', 'Không&#124; Bảo hành 1 năm.', 'Không&nbsp;Bảo hành 1 năm.',
    '> Không\n> Bảo hành 1 năm.', '> Không\nBảo hành 1 năm.', '- Không\n  Bảo hành 1 năm.', '**Không**\nbảo hành 1 năm.',
    'Không\u200bBảo hành 1 năm.',
  ], { allowedSentences });
});

test('inline HTML is transparent: the text the reader sees is matched', async () => {
  await blocks('policy:dat-coc', ['Đặt <em>cọc</em> 30%.', '<p>Đặt <strong>c</strong>ọc 30%.</p>']);
  await blocks('policy:showroom', ['Shop có show<span>room</span>.', 'Shop có <a href="/x">show</a>room.', '<span>show&#114;oom</span>']);
  await blocks('placeholder', ['[CẦN <em>XÁC</em> NHẬN: phí]', '<div>[CẦN <b>XÁC</b>\nNHẬN]</div>']);
});

test('invisible characters inside or between words are removed or read as a space, both forms matched', async () => {
  await blocks('policy:showroom', ['Shop có show\u200Eroom.', 'Shop có show\u200Froom.', 'Shop có show\u200broom.', 'Shop có show\u2060room.', 'Shop có show\u00adroom.', 'Shop có show&shy;room.', 'Shop có show\ufeffroom.', 'Shop có show\u034froom.', 'Shop có show\u2066room.']);
  await blocks('policy:dat-coc', ['đ\u034fặt cọc 30%', 'đặt cọ&NegativeThinSpace;c 30%', 'Đặt&NegativeThinSpace;cọc 30%.', 'Đặt\u200bcọc 30%.', 'Đặt\u2060cọc 30%.', 'Đặt\u00adcọc 30%.', 'đặt c\u200dọc 30%']);
  await blocks('placeholder', ['[C\u200bẦN XÁC NHẬN: phí]', '[CẦN\u2060XÁC NHẬN]']);
});

test('a topic cut across blocks between whole words fails: paragraphs, list items, table cells, heading and paragraph; hyphens and dashes join words', async () => {
  const table = (row) => `${row}\n|---|---|\n| a | b |`;
  await blocks('policy:dat-coc', ['Đặt\n\ncọc 30%.', '- Đặt\n- cọc 30%.', table('| Đặt | cọc |'), '## Đặt\ncọc 30%.', 'Đặt-cọc 30%.', 'Đặt_cọc 30%.', 'Đặt — cọc 30%.', 'Đặt -\n\ncọc 30%.']);
  await blocks('policy:showroom', ['Shop có show<span>room</span>.']);
  await blocks('policy:bao-hanh', ['Bảo\n\nhành 1 năm.', '- Bảo\n- hành 1 năm.', table('| Bảo | hành 1 năm |')]);
  await blocks('policy:cod', ['COD', 'Thanh toán COD.', 'Có COD.', '- thanh toán\n- khi nhận hàng']);
  await blocks('policy:kiem-hang', ['Được kiểm\n\nhàng.']);
  await blocks('policy:doi-tra', ['Đổi\n\ntrả 7 ngày.', '- Lỗi thì đổi\n- mới.']);
  await blocks('policy:giao-lap', ['Giao\n\nlắp tận quán.', table('| Lắp đặt | tại chỗ |')]);
  await blocks('policy:gia-si', ['Có giá\n\nsỉ.', '- Giá\n- sỉ từ 10 ghế.', table('| Giá | sỉ |')]);
});

test('the words of any policy phrase separated by a comma, slash, dash, "&" or "và" still fail', async () => {
  await blocks('policy:giao-lap', ['Shop giao, lắp bàn ghế.', 'giao/lắp', 'giao,lắp', 'giao - lắp', 'giao & lắp', 'giao và lắp']);
  await blocks('policy:doi-tra', ['Shop hỗ trợ đổi/trả trong 30 ngày.', 'Shop hỗ trợ đổi và trả trong 30 ngày.', 'Shop hỗ trợ đổi & trả trong 30 ngày.', 'Đổi, trả ghế nào cũng phải đo lại.']);
  await blocks('policy:dat-coc', ['Shop nhận đặt/cọc 50%.', 'Shop nhận đặt & cọc 50%.', 'Shop nhận đặt và cọc 50%.', 'Rào bằng tiền, cọc tre.']);
});

test('"màu đồng" + "kiểm tra"/"kiểm soát" is a colour and passes, comma or not; "đồng kiểm" without "màu" fails', async () => {
  for (const s of [
    'Khi chọn ghế chân màu đồng, kiểm tra kỹ lớp sơn và các mối hàn.', 'Khi chọn ghế chân màu đồng kiểm tra kỹ lớp sơn.',
    'Màu đồng kiểm soát tốt độ bóng.', 'màu đồng kiểm tra', 'màu đồng, kiểm tra', 'màu đồng kiểm soát',
  ]) {
    assert.deepEqual(await gate(s), [], s);
  }
  await blocks('policy:kiem-hang', ['đồng kiểm', 'Đồng kiểm.', 'Đồng kiểm với shipper.', 'Shop hỗ trợ đồng kiểm tra sản phẩm cùng shipper.', 'đồng kiểm soát', 'Màu đồng kiểm với shipper.']);
  await blocks('policy:doi-tra', ['đổi mới', 'Lỗi thì đổi mới.']);
});

test('accepted trade-off: a policy word cut mid-word between blocks, or words split by punctuation, pass', async () => {
  // Topics are matched on the post's words joined with one space, never glued: a reader of two
  // separate blocks sees two separate words ("Đặt c" / "ọc", "show" / "room"). These cases failed
  // before the despaced scan was dropped; gluing them also glued "co dãn" into "cod".
  const table = (row) => `${row}\n|---|---|\n| a | b |`;
  for (const s of [
    'Đặt c\n\nọc 30%.', '- Đặt c\n- ọc 30%.', table('| Đặt c | ọc |'), 'Đặt. Cọc 30%.',
    'Shop có show\n\nroom.', '- show\n- room', table('| show | room |'), 'Shop có show.room.',
    'Bả\n\no hành.', 'Có C\n\nOD.',
  ]) {
    assert.deepEqual(await gate(s), [], s);
  }
});

test('ordinary words and prose pass: no COD inside words, no phrase across punctuation, no placeholder without "["', async () => {
  for (const s of [
    'Vải bọc co dãn, ngồi lâu không nhăn.', 'Nhập code giảm giá khi nhắn Zalo.', 'Dán barcode lên thùng hàng.', 'Máy decode mã vạch.',
    'Mã CODE in trên tem.', 'Vải co\n\ndãn tốt.', 'Chọn vị trí đặt. Cọc tre làm hàng rào.', 'Chọn vị trí đặt.\n\nCọc tre làm hàng rào.',
    'Cần xác nhận kích thước lối đi.', 'Đo xong, …cần xác nhận kích thước lối đi.', 'Kích thước\n\ncần xác nhận với chủ quán.', '[1] cần xác nhận lại số ghế.',
    'Xem [xem thêm](/blog/can-xac-nhan-kich-thuoc) trước khi đặt.', '[xem thêm](/blog/can-xac-nhan-kich-thuoc)', '![Ảnh bàn](/img/can-xac-nhan.jpg)',
    '<a href="/blog/can-xac-nhan">Xem bài</a>', '<img src="/img/can-xac-nhan.jpg" alt="Ảnh bàn" width="1" height="1">',
  ]) {
    assert.deepEqual(await gate(s), [], s);
  }
  // Frontmatter prose too.
  assert.deepEqual(gateHtml('<p>Sạch.</p>', undefined, ['Kích thước cần xác nhận với chủ quán', 'Vải co dãn, có code']), []);
});

test('an ordinary word next to a real violation still reports the violation, and only it', async () => {
  assert.deepEqual(await rules('Vải co dãn. Đặt cọc 30%.'), ['policy:dat-coc']);
  assert.deepEqual(await rules('Nhập code giảm giá.\n\nThanh toán COD.'), ['policy:cod']);
  assert.deepEqual((await gate('Dán barcode. Có COD.')).map((i) => [i.rule, i.match]), [['policy:cod', 'COD']]);
  assert.deepEqual(await rules('Cần xác nhận kích thước.\n\n[CẦN XÁC NHẬN: phí]'), ['placeholder']);
});

test('known leftover: a Markdown link whose text starts with the placeholder words is bracketed in the source and fails', async () => {
  assert.deepEqual(await rules('[cần xác nhận kích thước](/x)'), ['placeholder']);
});

test('across blocks, an allowlisted sentence is left out whole, never cut out of the text', async () => {
  const allowedSentences = ['Bảo hành 1 năm.', 'Hàng lắp sẵn.'];
  for (const s of ['Bảo hành 1 năm.', 'Hàng lắp sẵn.\n\nBảo hành 1 năm.', '- Hàng lắp sẵn.\n- Bảo hành 1 năm.', 'Không\n\nBảo hành 1 năm.']) {
    assert.deepEqual(await gate(s, { allowedSentences }), [], s);
  }
  await blocks('policy:bao-hanh', ['Không bảo hành 1 năm.', 'Không&#10;&#10;Bảo hành 1 năm.', 'Bảo\n\nhành 1 năm.', 'Bảo hành\n\n1 năm.', 'Bảo hành 1 năm.\n\nBảo\n\nhành 2 năm.'], { allowedSentences });
  await blocks('policy:dat-coc', ['Đặt\n\nBảo hành 1 năm.\n\ncọc 30%.'], { allowedSentences });
});

test('frontmatter strings are plain text blocks: line breaks and invisible characters normalized, entities shown as written', () => {
  const fm = (text) => gateHtml('<p>Sạch.</p>', undefined, [text]).map((i) => i.rule);
  assert.deepEqual(fm('Đặt\ncọc trước'), ['policy:dat-coc']);
  assert.deepEqual(fm('Shop có show\u200eroom'), ['policy:showroom']);
  assert.deepEqual(fm('Shop có show&#114;oom'), [], 'the page prints the frontmatter escaped: the reader sees "show&#114;oom"');
});

test('unknown named references (&constructor;, &toString;, ...) are literal text: no throw, the post passes', async () => {
  const names = ['&constructor;', '&toString;', '&hasOwnProperty;', '&__proto__;', '&valueOf;', '&unknown;'];
  for (const name of names) {
    assert.deepEqual(await gate(`Ghế ${name} bền.`), [], name);
    assert.deepEqual(gateHtml(`<p>Ghế ${name} bền.</p>`), [], `literal HTML: ${name}`);
  }
  assert.deepEqual(htmlBlocks('<p>&constructor;&toString;&hasOwnProperty;&__proto__;&#0;&#x110000;</p>'), ['&constructor;&toString;&hasOwnProperty;&__proto__;\uFFFD\uFFFD']);
  // Still matched around them.
  assert.ok((await rules('&constructor; Đặt cọc 30%.')).includes('policy:dat-coc'));
});

test('no rendered HTML, or a matcher that throws, is a gate-error for the file, not a crash', () => {
  assert.deepEqual(gateHtml(undefined).map((i) => [i.file, i.rule]), [[FILE, 'gate-error']]);
  const broken = { findFabricated: () => { throw new RangeError('Invalid code point NaN'); } };
  assert.deepEqual(checkPostContent({ file: FILE, html: '<p>Chữ.</p>', frontmatter: [] }, broken),
    [{ file: FILE, rule: 'gate-error', match: 'Invalid code point NaN', text: 'the content gate could not read this post' }]);
});
