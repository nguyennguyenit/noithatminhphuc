// How the blog content gate reads a published post (src/lib/blog/content-gate.ts,
// `checkPublishedPost`): blocks of the rendered HTML, placeholders, the two lists of the shared
// matcher, and which text speaks for the shop. What the shop's policy lets a post say is in
// tests/blog-gate-policy-claims.test.mjs. Markdown cases are rendered with the build's own pipeline
// (helpers/render-markdown.mjs), so each case is checked on the HTML a build would produce.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fab from './helpers/fabricated-content.mjs';
import { readFixture } from './helpers/blog-fixtures.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import { checkPublishedPost, htmlBlocks, shopVoice } from '../src/lib/blog/content-gate.ts';

const FILE = 'src/content/blog/x.md';
const gateHtml = (html, { frontmatter = [], faq, source } = {}) => checkPublishedPost({ file: FILE, html, frontmatter, faq, source }, fab);
/** The gate on a Markdown body rendered as the build does, with the same Markdown as the post source. */
const gate = async (markdown, input) => gateHtml(await renderMarkdown(markdown), { source: markdown, ...input });
const rules = async (markdown, input) => (await gate(markdown, input)).map((i) => i.rule);
/** Asserts each Markdown body fails with `rule`. */
async function blocks(rule, bodies) {
  for (const body of bodies) assert.ok((await rules(body)).includes(rule), `${rule}: ${JSON.stringify(body)} → ${JSON.stringify(await gate(body))}`);
}
async function passes(bodies) {
  for (const body of bodies) assert.deepEqual(await gate(body), [], body);
}

test('a placeholder fails in any case or spacing, in the body or the frontmatter', async () => {
  await blocks('placeholder', ['Phí giao: [CẦN XÁC NHẬN: phí].', 'Phí [cần xác nhận] nhé.', 'Giá [ Cần  Xác Nhận ].', '[CAN XAC NHAN: ảnh]', '[CẦN&nbsp;XÁC NHẬN: phí]', '[**CẦN XÁC NHẬN**: phí]', '[C\u200bẦN XÁC NHẬN: phí]']);
  assert.equal((await rules('Hai chỗ [CẦN XÁC NHẬN: a] và [CẦN XÁC NHẬN: b].')).filter((r) => r === 'placeholder').length, 2);
  const issues = gateHtml('<p>Sạch.</p>', { frontmatter: ['Tiêu đề [CẦN XÁC NHẬN: tên]'] });
  assert.deepEqual(issues.map((i) => [i.file, i.rule, i.match]), [[FILE, 'placeholder', '[CẦN XÁC NHẬN: tên]']]);
});

test('a placeholder cut across blocks, or only in the Markdown source, fails', async () => {
  await blocks('placeholder', [
    '[CẦN XÁC\n\nNHẬN: phí giao hàng]', '[CẦN XÁ\n\nC NHẬN: phí]', '- [CẦN XÁC\n- NHẬN: phí]', '| [CẦN XÁC | NHẬN: phí] |\n|---|---|\n| a | b |',
    'Ảnh.\n\n<!-- [CẦN XÁC NHẬN: ảnh] -->', '<img src="/a.jpg" alt="[CẦN XÁC NHẬN: ảnh]" width="1" height="1">',
  ]);
  assert.deepEqual(gateHtml('<p>NHẬN: tên]</p>', { frontmatter: ['Tiêu đề [CẦN XÁC'] }).map((i) => [i.rule, i.match]), [['placeholder', '[cầnxácnhận']]);
  assert.deepEqual(gateHtml('<p>Ảnh.</p>', { source: '---\ntitle: "[CẦN XÁC NHẬN]"\n---\n\nẢnh.\n' }), [], 'the YAML frontmatter is left out of the source: its strings are the frontmatter blocks');
});

test('prose that only shares words with the placeholder passes; a link text starting with them is a known leftover', async () => {
  await passes([
    'Cần xác nhận kích thước lối đi.', 'Kích thước\n\ncần xác nhận với chủ quán.', '[1] cần xác nhận lại số ghế.',
    'Xem [xem thêm](/blog/can-xac-nhan-kich-thuoc) trước khi đặt.', '![Ảnh bàn](/img/can-xac-nhan.jpg)',
  ]);
  assert.deepEqual(await rules('[cần xác nhận kích thước](/x)'), ['placeholder']);
});

test('blocks of rendered HTML: one per block element, nested blocks apart, inline markup joined, hidden content skipped', async () => {
  const html = await renderMarkdown('## Tiêu đề\n\n- **Hàng lắp sẵn.** Xem [ghế](/san-pham/ghe-cafe/).\n\n  Đoạn hai.\n- Mục\n\n> Trích\n\n| Mẫu | Giá |\n|---|---|\n| [Bàn](/x/) | 88.000 |\n\nshow<span>room</span> a<br>b <script>x</script><!-- c -->');
  assert.deepEqual(htmlBlocks(html).map((b) => b.replace(/\s+/g, ' ').trim()), [
    'Tiêu đề', 'Hàng lắp sẵn. Xem ghế.', 'Đoạn hai.', 'Mục', 'Trích', 'Mẫu', 'Giá', 'Bàn', '88.000', 'showroom a b',
  ]);
  assert.deepEqual(htmlBlocks('<ul><li>Đặt<ul><li>cọc</li></ul></li></ul><pre><code><span>a</span>&amp;b</code></pre>'), ['Đặt', 'cọc', 'a&b']);
  assert.deepEqual(htmlBlocks('<p>&constructor;&toString;&#0;</p>'), ['&constructor;&toString;\uFFFD'], 'an unknown named reference is literal text');
});

test('shop voice: from the sentence naming the shop to the end of its block, the list after it, the section of a heading naming it, the answer of a FAQ naming it', () => {
  const p = { listItem: false };
  const li = { listItem: true };
  const h = (heading) => ({ heading, listItem: false });
  // A sentence naming the shop, and what follows it in the block.
  const mixed = 'Thị trường bán nhiều mẫu. Minh Phúc bán ghế sắt. Bảo hành tuỳ mẫu.';
  assert.deepEqual(shopVoice([p, p, p], ['Ghế sắt bền. Bảo hành tuỳ nơi bán.', mixed, 'Chúng tôi tư vấn.']), [-1, mixed.indexOf('Minh Phúc'), 0]);
  // The list items right after a block in shop voice, until the next block that is no list item.
  assert.deepEqual(shopVoice([p, li, li, p, li], ['Shop cam kết:', 'Bảo hành.', 'Giao hàng.', 'Mẹo chọn ghế:', 'Đo mặt bằng.']), [0, 0, 0, -1, -1]);
  // A list item naming the shop speaks for itself and for the list nested under it, not for the items beside it.
  const nested = (depth) => ({ listItem: true, depth });
  assert.deepEqual(shopVoice([nested(1), nested(2), nested(1)], ['Minh Phúc cam kết:', 'Tư vấn.', 'Nơi khác: tuỳ xưởng.']), [0, 0, -1]);
  // Table cells: after a block in shop voice, and after a cell naming the shop in the same row.
  const cell = (row) => ({ listItem: true, row });
  assert.deepEqual(shopVoice([p, cell(1), cell(1)], ['Bảng phí của Minh Phúc:', 'Giao hàng', 'Theo đơn']), [0, 0, 0]);
  assert.deepEqual(shopVoice([cell(1), cell(1), cell(2), cell(2)], ['Xưởng khác', '6 tháng', 'Minh Phúc', 'Một năm']), [-1, -1, 0, 0]);
  // The section of a heading naming the shop, sub-headings included, down to the next heading of the same or a higher level.
  assert.deepEqual(
    shopVoice([h(2), p, h(2), p, h(3), p, h(2), p], ['Chọn ghế', 'Đo quán.', 'Nội Thất Minh Phúc', 'Bảo hành.', 'Giao hàng', 'Toàn quốc.', 'Kết luận', 'Đo trước.']),
    [-1, -1, 0, 0, 0, 0, -1, -1],
  );
  // A FAQ answer is shop voice when its question names the shop.
  assert.deepEqual(shopVoice([p, p, p, p], ['Minh Phúc bảo hành bao lâu?', 'Một năm.', 'Ghế sắt bền không?', 'Bền.'], [true, false, true, false]), [0, 0, -1, -1]);
  // Any case, a line break inside the name; never inside another word.
  assert.deepEqual(shopVoice([p, p, p, p], ['NỘI THẤT MINH\u00a0PHÚC giao hàng.'.normalize('NFC').replace(/\s+/gu, ' '), 'noithatminhphuc.com có mẫu.', 'Nhiều workshop làm ghế.', 'Vào Shopee xem giá.']), [0, 0, -1, -1]);
  // "shop" as any shop names no one.
  assert.deepEqual(shopVoice([p, p, p, p, p], ['Shop giao hàng.', 'Nhiều shop online bán ghế.', 'Kinh nghiệm mở shop cafe.', 'Coffee shop nhỏ.', 'Shop khác bán đắt hơn.']), [0, -1, -1, -1, -1]);
});

test('the shop-voice list of the shared matcher fails where the post speaks for the shop, and only there', async () => {
  const promises = ['tư vấn miễn phí', 'bảo hành trọn đời', 'hỗ trợ 24/7', 'bàn gỗ tự nhiên', 'ghế phong cách Bắc Âu', 'đội ngũ chuyên gia', 'lắp đặt tận nơi', 'luôn còn hàng', 'xưởng ở Đông Anh'];
  for (const promise of promises) assert.ok(fab.findFabricated(promise).length > 0, `positive control: ${promise}`);
  for (const promise of promises) {
    await blocks('fabricated', [
      `Nội Thất Minh Phúc có ${promise}.`, `Chúng tôi có ${promise}.`, `Minh Phúc cam kết:\n\n- ${promise}`,
      `## Nội Thất Minh Phúc\n\nCam kết ${promise}.`, `## Vì sao chọn Minh Phúc\n\n### Dịch vụ\n\nCam kết ${promise}.`,
      `Shop có <em>${promise}</em>.`,
    ]);
    // The same words as trade knowledge, in a post that names the shop elsewhere.
    await passes([`Nhiều nơi bán có ${promise}.`, `## Mẹo chọn ghế\n\nNhiều nơi có ${promise}.\n\n## Nội Thất Minh Phúc\n\nXem mẫu tại trang sản phẩm.`, `Nhiều nơi có ${promise}. Minh Phúc có mẫu ghế sắt.`]);
  }
  const fm = (frontmatter, faq) => gateHtml('<p>Sạch.</p>', { frontmatter, faq }).map((i) => i.rule);
  assert.deepEqual(fm(['Minh Phúc tư vấn miễn phí']), ['fabricated']);
  assert.deepEqual(fm(['Ghế gỗ tự nhiên cho quán cafe: ưu nhược điểm']), []);
  assert.deepEqual(fm([], [{ q: 'Minh Phúc có lắp đặt không?', a: 'Có, lắp đặt tận nơi.' }]), ['fabricated']);
  assert.deepEqual(fm([], [{ q: 'Ghế gỗ nào bền?', a: 'Gỗ tự nhiên bền hơn gỗ ép.' }]), []);
});

test('the anywhere list fails in any text of the post, cut between blocks or hidden by markup too', async () => {
  for (const s of ['Ghế Coffee Oak bền.', 'Văn phòng ở Van Phuc City.', 'Mở cửa T2 - CN.', 'Bấm Sao chép.', 'Ghế caming.']) {
    assert.ok(fab.findFabricated(s, 'anywhere').length > 0, `positive control: ${s}`);
    await blocks('fabricated', [s, `- **${s}**`, `## ${s}`]);
  }
  await blocks('fabricated', ['Ghế Coffee\n\nOak bền.', 'Ghế Coffee\u200b Oak.', 'Ghế <em>Coffee</em> Oak.', 'Minh Phúc tư vấn miễn\u200bphí.', 'Minh Phúc tư vấn <em>miễn</em> phí.']);
});

test('trade knowledge passes untouched: materials, styles, market prices, other sellers, the reader\'s own café', async () => {
  await passes([
    'Gỗ tự nhiên là xương sống của quán vintage; gỗ thông sơn gốc nước giả cổ giá mềm.',
    'Phong cách Bắc Âu (Scandinavian) hợp ghế Eames chân gỗ.',
    'Một chiếc ghế bền giá 850.000đ dùng 4 năm tốn khoảng 212.000đ/năm, tiết kiệm hơn ghế 600.000đ dùng 2 năm.',
    'Nhiều xưởng bảo hành khung 6–12 tháng; hỏi rõ trước khi đặt cọc 30%.',
    'Một số nhà bán miễn phí giao nội thành khi đơn đạt 5–10 triệu đồng.',
    'Quán mở cửa từ 6h đến 22h nên chọn ghế dễ lau.',
    'Vốn cần chuẩn bị 150–350 triệu đồng, đã cộng cọc mặt bằng 3 tháng.',
    'Sau 1 năm sử dụng nên siết lại ốc; lau ghế 7 ngày một lần.',
    'Sợi nhựa có chất ổn định UV giữ màu 5–10 năm tùy cách bảo quản.',
    'Hàng thanh lý tồn kho rẻ hơn 25–35% nhưng hiếm khi đủ số lượng.',
    'Bàn cao 75 cm đi với ghế ngồi cao 45 cm.', 'Vải bọc co dãn, có barcode.', 'Mẫu "Lá" -- bền... rẻ.',
    'Nhiều shop online bảo hành 5 năm, tư vấn miễn phí; chủ shop cafe nên hỏi kỹ.',
    '| Bên bán | Cam kết |\n|---|---|\n| Xưởng khác | Bảo hành 5 năm, giao miễn phí |',
  ]);
  // What the frontmatter says does not carry into the body.
  assert.deepEqual(await gate('- Gỗ tự nhiên bền hơn ván ép.', { frontmatter: ['Minh Phúc chia sẻ cách chọn ghế.'] }), []);
  const { frontmatter, body } = readFixture('bai-mau-kiem-thu.md');
  assert.deepEqual(gateHtml(await renderMarkdown(body), { frontmatter: [frontmatter.title, frontmatter.seoTitle, frontmatter.description], faq: frontmatter.faq }), []);
});

test('no rendered HTML, or a matcher that throws, is a gate-error for the file, not a crash', () => {
  assert.deepEqual(gateHtml(undefined).map((i) => [i.file, i.rule]), [[FILE, 'gate-error']]);
  const broken = { findFabricated: () => { throw new RangeError('Invalid code point NaN'); } };
  assert.deepEqual(checkPublishedPost({ file: FILE, html: '<p>Chữ.</p>', frontmatter: [] }, broken),
    [{ file: FILE, rule: 'gate-error', match: 'Invalid code point NaN', text: 'the content gate could not read this post' }]);
});
