// The blog content gate compares policy and price sentences with the claims of
// src/data/shop-policy.json (src/lib/blog/policy-claims.ts): a claim stated as the data writes it
// passes, a sentence about a claim with another value, a negation or added words is blocked as
// `policy-claim`, naming the data claim, and ordinary sentences that share words with old policy
// keywords pass. Every case runs through selectPublishedPosts, the function the build calls, on the
// body rendered by the build's Markdown pipeline. Claim sentences come from the JSON; the other
// sentences are fixtures of this file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as fab from './helpers/fabricated-content.mjs';
import { parsePost } from './helpers/blog-fixtures.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import { blogPostSchema } from '../src/lib/blog/schema.ts';
import { selectPublishedPosts } from '../src/lib/blog/select-posts.ts';
import { compileClaims, findUnansweredPolicyQuestions } from '../src/lib/blog/policy-claims.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { parseSnapshot } from '../src/lib/catalog/snapshot.ts';

const POLICY = JSON.parse(readFileSync(new URL('../src/data/shop-policy.json', import.meta.url), 'utf8'));
const CLAIMS = Object.values(POLICY.claims).map((c) => c.text);
/** The catalog models of the committed snapshot, grouped as the build groups them. */
const MODELS = groupCatalog(parseSnapshot(readFileSync(new URL('../src/data/catalog-snapshot.json', import.meta.url), 'utf8')).variations).models;
const FILE = 'src/content/blog/bai-kiem-thu-cong.md';
const DATA = {
  title: 'Bài kiểm thử cổng nội dung',
  description: 'Bài chỉ dùng trong kiểm thử cổng nội dung.',
  slug: 'bai-kiem-thu-cong',
  intent: 'informational',
  sources: ['https://www.noithatminhphuc.com/san-pham/ghe-cafe/'],
};

/** Problem lines of the selection of one post with `body` (and `faq` in its frontmatter), empty when it is selected, against the catalog `models`. The file is not on disk. */
async function problems(body, { draft = false, models = MODELS, faq } = {}) {
  const entry = { id: DATA.slug, filePath: FILE, rendered: { html: await renderMarkdown(body) }, data: blogPostSchema.parse({ ...DATA, draft, faq }) };
  try {
    selectPublishedPosts([entry], { models, matcher: fab });
    return [];
  } catch (error) {
    return error.message.split('\n').slice(1).map((line) => line.trim());
  }
}

/** The rule of a problem line `<file>: <rule> "<match>" in: …`. */
const ruleOf = (line) => line.slice(FILE.length + 2).split(' ')[0];
const lower = (s) => s[0].toLocaleLowerCase('vi') + s.slice(1);
const withoutStop = (s) => s.replace(/\.$/u, '');

/** Asserts `body` is blocked as a policy-claim naming `claim` (when given) and by no old topic rule. */
async function assertBlocked(body, claim) {
  const lines = await problems(body);
  assert.ok(lines.some((l) => ruleOf(l) === 'policy-claim' && (!claim || l.endsWith(`(src/data/shop-policy.json: "${claim}")`))), `${JSON.stringify(body)} → ${JSON.stringify(lines)}`);
  assert.ok(!lines.some((l) => ruleOf(l).startsWith('policy:')), `no keyword topic rule: ${JSON.stringify(lines)}`);
}

/** Asserts `body` is blocked by a policy rule (a claim mention or a number the data does not write) or as fabricated. */
async function assertGateBlocks(body, options) {
  const lines = await problems(body, options);
  assert.ok(lines.some((l) => ['policy-claim', 'policy-number', 'fabricated'].includes(ruleOf(l))), `${JSON.stringify(body)} → ${JSON.stringify(lines)}`);
}

test('every claim of src/data/shop-policy.json stated as written passes in a published post', async () => {
  for (const claim of CLAIMS) {
    for (const body of [claim, `- ${claim}`, `## ${withoutStop(claim)}`, `| Chính sách |\n|---|\n| ${claim} |`, `Mua ghế cho quán.\n\n${claim}`]) {
      assert.deepEqual(await problems(body), [], body);
    }
  }
  assert.deepEqual(await problems(CLAIMS.join(' ')), [], 'all claims in one paragraph');
  assert.deepEqual(await problems(`${CLAIMS[0]} Nhắn Zalo 0799169486 với mẫu và số lượng.`), [], 'a claim followed by another sentence');
});

test('a policy or price sentence with another value or wording than the data is blocked by comparison with the data', async () => {
  // The examples of the issue, then every claim with a number written with other numbers.
  for (const body of ['Bảo hành 2 năm.', 'Đổi mới trong 30 ngày.', 'Có giá sỉ.', 'Đặt cọc 50%.']) await assertBlocked(body);
  const numbered = CLAIMS.filter((c) => /\d/u.test(c));
  assert.ok(numbered.length > 0, 'positive control: the data has claims with numbers');
  for (const claim of numbered) await assertBlocked(claim.replace(/\d+/gu, (d) => String(Number(d) + 1)), claim);
});

test('a policy sentence with a period, an hour, a share or a sum the data does not write is blocked, naming the claim', async () => {
  // [sentence, claim or policy page title it is on]; the words come from the claim, the number does not.
  for (const [body, claim] of [
    ['Đổi trả trong 30 ngày.', 'Đổi mới trong 7 ngày.'],
    ['Đổi hàng trong 2 tuần.', 'Đổi mới trong 7 ngày.'],
    ['Tiền cọc 30%.', 'Chỉ đơn lớn hoặc đơn đặt riêng mới cần đặt cọc.'],
    ['Cọc trước 1 triệu.', 'Chỉ đơn lớn hoặc đơn đặt riêng mới cần đặt cọc.'],
    ['Đặt cọc 500.000đ.', 'Chỉ đơn lớn hoặc đơn đặt riêng mới cần đặt cọc.'],
    ['Bảo hành 24 tháng.', 'Bảo hành 1 năm.'],
    ['Giao hàng trong 3 ngày.', 'Chính sách giao hàng'],
    ['Giao hàng trong 48 giờ.', 'Chính sách giao hàng'],
    ['Mở cửa 7h–22h.', 'Kho mở cửa 8h–20h.'],
    ['Quán mở cửa từ 6h đến 22h nên chọn ghế dễ xếp.', 'Kho mở cửa 8h–20h.'],
    ['Ghé showroom lúc 9h.', 'Không có showroom.'],
    ['Quán nên đổi mới bàn ghế sau 2 năm.', 'Đổi mới trong 7 ngày.'],
  ]) {
    await assertBlocked(body, claim);
  }
});

test('two hours are one range only when joined right away by a dash or "đến"/"tới": words between them keep each hour on its own', async () => {
  for (const [body, claim] of [
    ['Kho mở cửa 8h, đóng cửa trước 20h.', 'Kho mở cửa 8h–20h.'],
    ['Kho mở cửa 8h, nghỉ đến 20h.', 'Kho mở cửa 8h–20h.'],
    ['Kho mở cửa 8h. Không nhận khách trước 20h.', 'Kho mở cửa 8h–20h.'],
    ['Tư vấn 8h, không đến 21h.', 'Tư vấn 8h–21h.'],
  ]) {
    await assertBlocked(body, claim);
  }
  for (const body of ['Kho mở cửa 8h–20h.', 'Kho mở cửa 8h-20h.', 'Kho mở cửa 8 giờ đến 20 giờ.', 'Kho mở cửa 8h tới 20h.', 'Tư vấn 8h–21h.', 'Tư vấn 8 giờ sáng đến 9 giờ tối.']) {
    assert.deepEqual(await problems(body), [], body);
  }
});

test('a sentence with a shop service word blocks every period, hour, share, sum or distance the data does not write, in any notation', async () => {
  for (const body of [
    // Hours split by words, and a warranty the data does not give.
    'Kho mở cửa 8h, đóng cửa trước 20h.',
    'Kho mở cửa 8h, nghỉ đến 20h.',
    'Tư vấn 8h, không đến 21h.',
    'Kho mở cửa 8h. Không nhận khách trước 20h.',
    'Đổi trả trong 30 ngày.',
    'Bảo hành vĩnh viễn.',
    // Delivery time, deposit, share: any unit or spelling.
    'Giao hàng trong 48h.',
    'Giao hàng trong 48 giờ.',
    'Tiền cọc 500.000₫.',
    'Tiền cọc 500.000 đ.',
    'Tiền cọc 50 phần trăm.',
    'Tiền cọc 30%.',
    // The service word in another clause than the number, or without the data's words.
    'Đổi trả, trong 30 ngày.',
    'Shop ship trong 30 ngày.',
    'Vận chuyển trong 30 ngày.',
    'Giao trong 24 giờ.',
    'Hoàn tiền 100%.',
    'Sau 2 năm, quán nên đổi mới bàn ghế.',
    // Weeks, numbers in words, short money units, discounts, distances.
    'Giao trong 2 tuần.',
    'Đổi mới trong ba ngày.',
    'Bảo hành hai mươi năm.',
    'Đổi trả trong mười lăm ngày.',
    'Cọc 1tr.',
    'Cọc năm trăm nghìn.',
    'Giảm 10%.',
    'Miễn cước 5km.',
    'Giao hàng lúc 8 giờ.',
    'Nhận ưu đãi 10% khi mua 4 ghế.',
    'Phí lắp đặt 50k.',
    'Hoàn thiện trong 3 ngày.',
  ]) {
    await assertGateBlocks(body);
  }
});

test('a price passes only when it is a price of the catalog the build reads', async () => {
  const price = MODELS[0].priceFrom;
  const written = price.toLocaleString('de-DE');
  assert.ok(MODELS.length > 0 && price > 0, 'positive control: the snapshot has priced models');
  for (const body of [`Giá từ ${written} đồng.`, `Ghế ${MODELS[0].title} giá từ ${written}đ. Bảo hành 1 năm.`, `Ghế giá từ ${written} đồng, chân sắt sơn tĩnh điện.`]) {
    assert.deepEqual(await problems(body), [], body);
  }
  const prices = new Set(MODELS.flatMap((m) => [m.priceFrom, ...m.options.map((o) => o.priceFrom)]));
  let other = price + 1000;
  while (prices.has(other)) other += 1000;
  for (const body of [`Giá từ ${other.toLocaleString('de-DE')} đồng.`, `Giá chỉ ${other / 1000}k.`, `Tiền cọc ${written} đồng.`, `Phí ship ${written}đ.`]) await assertGateBlocks(body);
  // The same real price is blocked when the catalog does not have it.
  await assertGateBlocks(`Giá từ ${written} đồng.`, { models: [] });
});

test('a claim asked as a question is not the claim; "vĩnh viễn" is a fabricated warranty', async () => {
  for (const [body, claim] of [['Bảo hành 1 năm?', 'Bảo hành 1 năm.'], ['Không có showroom?', 'Không có showroom.']]) await assertBlocked(body, claim);
  for (const body of ['Bảo hành vĩnh viễn.', 'Giao hàng toàn quốc, bảo hành vĩnh viễn.']) {
    assert.ok((await problems(body)).some((l) => ruleOf(l) === 'fabricated'), body);
  }
});

test('nationwide delivery: the claim and its other wordings pass; another phrase, number, subject or a negation is blocked', async () => {
  const claim = POLICY.claims.nationwideDelivery.text;
  assert.equal(claim, 'Giao hàng toàn quốc.');
  for (const body of [claim, 'Shop ship toàn quốc.', 'Chúng tôi vận chuyển hàng toàn quốc.', 'Cửa hàng giao hàng toàn quốc.', `Mua ghế cho quán.\n\n${claim}`]) {
    assert.deepEqual(await problems(body), [], body);
  }
  // Each branch that blocks: a fabricated phrase the delivery wording does not excuse...
  for (const [body, match] of [['Giao hàng toàn quốc miễn phí.', 'miễn phí'], ['Ship toàn quốc 24/7.', '24/7'], ['Hơn 500 khách trên toàn quốc.', 'toàn quốc'], ['Thương hiệu số 1 toàn quốc.', 'toàn quốc']]) {
    const lines = await problems(body);
    assert.ok(lines.some((l) => ruleOf(l) === 'fabricated' && l.includes(`"${match}"`)), `${body} → ${JSON.stringify(lines)}`);
  }
  // ...a number the data does not write (no fabricated phrase in it)...
  const numbered = await problems('Giao hàng toàn quốc trong 3 ngày.');
  assert.ok(numbered.length > 0 && numbered.every((l) => ['policy-claim', 'policy-number'].includes(ruleOf(l))), JSON.stringify(numbered));
  // ...and the claim's words with something else around them.
  for (const body of ['Shop không ship toàn quốc.', 'Lưu ý: ship toàn quốc.', 'Giao toàn quốc.', 'Giao hàng toàn quốc miễn phí.']) await assertBlocked(body, claim);
});

test('the data\'s numbers in any notation, policy sentences without a number and technical numbers pass', async () => {
  for (const body of [
    // The data's values, written otherwise or in other words.
    'Đổi hàng trong 1 tuần.',
    'Mở cửa 8h–20h.',
    'Mở cửa 8 giờ sáng đến 8 giờ tối.',
    'Ghé kho lúc 8h.',
    // No number: not this check (a known leftover, see policy-claims.ts).
    'Đổi trả dễ dàng.',
    'Giao hàng tận nơi.',
    'Tiền cọc tuỳ đơn.',
    // A number of another unit, next to the words of a claim or not.
    'Bàn rộng 120 cm.',
    'Mặt dày 25 mm.',
    'Khung inox 304 bền.',
    'Bộ 4 ghế cho quán 20 chỗ.',
    'Ghế cao 45 cm, bảo hành tốt.',
    'Khung inox 304 dễ bảo hành.',
    'Bàn 120 cm dễ đổi chỗ.',
    'Cọc tre cao 2 m.',
    'Ghế chịu tải 150 kg, đổi màu theo yêu cầu.',
    // A policy-kind number in a sentence without a service word, or a price of the catalog.
    'Ghế giá từ 95.000 đồng, bảo hành tốt.',
    'Đơn giá từ 88.000 đồng.',
    'Ghế xếp gọn 30% diện tích.',
    'Quán bán 200 ly mỗi ngày.',
  ]) {
    assert.deepEqual(await problems(body), [], body);
  }
});

test('a claim with a negation, a lead-in or added words is not the claim and is blocked', async () => {
  for (const claim of CLAIMS) {
    await assertBlocked(`Không ${lower(claim)}`, claim);
    await assertBlocked(`Lưu ý: ${claim}`, claim);
    await assertBlocked(`${withoutStop(claim)} cho khung ghế, trừ nệm.`, claim);
  }
});

test('sentences blocked by the old policy keywords pass with no hand-written exemption', async () => {
  // Sentences of the PR #15 review rounds the keyword topics blocked or nearly blocked.
  for (const body of [
    'Khi chọn ghế chân màu đồng, kiểm tra kỹ lớp sơn và các mối hàn.',
    'Chọn tông màu đồng và kiểm tra độ bền của lớp phủ.',
    'Khung màu đồng, kiểm tra độ chắc tay.',
    'Ghế bọc vải màu đồng/kiểm tra lại tông.',
    'Lớp mạ đồng kiểm soát độ bóng.',
    'Nếu muốn tiết kiệm tiền, cọc tre là lựa chọn trang trí sân.',
    'Nếu màu sắc không thay đổi, mới nhìn vào rất khó phân biệt.',
    'Khi muốn thay đổi, trả ghế về vị trí cũ.',
    'Khi kiểm tra bàn giao, lắp thử từng bộ phận.',
    'Đổi mới không gian quán cà phê.',
    'Sản phẩm đổi mới thiết kế năm nay.',
    'Cọc tre là lựa chọn trang trí sân.',
    'Giao lắp tận nhà.',
    'Ghé showroom.',
    'Vải bọc có độ co dãn tốt.',
    'Nhập mã code để nhận ưu đãi.',
    'Mỗi mẫu có một code riêng.',
    'Kiểm tra barcode trên thùng hàng.',
    'Hãy cân nhắc vị trí đặt. Cọc tre có thể dùng để trang trí sân vườn.',
    '## Chọn vị trí đặt\n\nCọc tre trang trí sân.',
    '| Vị trí đặt | Cọc trang trí |\n|---|---|\n| Góc | Tre |',
    'Quy trình kiểm\n\nhàng nhập kho mỗi sáng.',
    'Nhắn Zalo để được tư vấn.',
    // "Quán mở cửa từ 6h đến 22h …" is now blocked: "mở cửa" with hours the data does not write
    // (see the number test above); the café's hours worded without the claim's words still pass.
    'Quán bán từ 6h đến 22h nên chọn ghế dễ xếp.',
    'Nhận báo giá cho quán.',
    'Ghế có giá từ 88.000 đồng.',
  ]) {
    assert.deepEqual(await problems(body), [], body);
  }
});

test('drafts skip the gate: a draft with claims outside the data and a placeholder is not built and fails nothing', async () => {
  assert.deepEqual(await problems('Bảo hành 2 năm. Có giá sỉ. [CẦN XÁC NHẬN: phí]', { draft: true }), []);
  const posts = readdirSync('src/content/blog').filter((f) => f.endsWith('.md'));
  assert.ok(posts.length > 0, 'positive control: the repo has blog posts');
  const entries = await Promise.all(posts.map(async (name) => {
    const { frontmatter, body } = parsePost(readFileSync(`src/content/blog/${name}`, 'utf8'));
    return { id: frontmatter.slug, filePath: `src/content/blog/${name}`, rendered: { html: await renderMarkdown(body) }, data: blogPostSchema.parse(frontmatter) };
  }));
  assert.ok(entries.every((e) => e.data.draft), 'every post of the repo is a draft');
  assert.deepEqual(selectPublishedPosts(entries, { models: [], matcher: fab }), []);
});

test('a catalog price passes only in a sentence about a product: the same sum as a delivery, installation, deposit or fee is blocked', async () => {
  const prices = new Set(MODELS.flatMap((m) => [m.priceFrom, ...m.options.map((o) => o.priceFrom)]));
  assert.ok(prices.has(130000) && prices.has(55000), 'positive control: 130.000 and 55.000 are catalog prices');
  for (const body of [
    'Giá vận chuyển 130.000 đồng.',
    'Giá cước 130.000 đồng.',
    'Giá giao hàng 130.000 đồng.',
    'Giá lắp đặt 130.000 đồng.',
    'Giá ship 130.000 đồng.',
    'Phí ship 130.000 đồng.',
    'Cước 130.000 đồng.',
    'Tiền cọc 130.000 đồng.',
    'Giá phí giao 55.000 đồng.',
  ]) {
    await assertGateBlocks(body);
  }
  for (const body of ['Giá từ 130.000 đồng.', 'Giá từ 55.000 đồng.', 'Ghế giá từ 130.000 đồng.']) {
    assert.deepEqual(await problems(body), [], body);
  }
});

test('a space between a number and "h" reads the same as none: a delivery time in hours is blocked; CSS and clock times are not periods', async () => {
  for (const body of ['Giao trong 48 h.', 'Giao hàng trong 24 h.', 'Giao hàng trong 48 giờ.', 'Giao hàng trong 48h.', 'Giao trong 24 giờ.', 'Giao trong 36 h.']) {
    await assertGateBlocks(body);
  }
  for (const body of ['Kho mở cửa 8h–20h.', 'Kho mở cửa 8 h–20 h.', 'Tư vấn 8h–21h.', 'Ghé kho lúc 8 h.']) {
    assert.deepEqual(await problems(body), [], body);
  }
});

test('"vĩnh viễn" blocks a shop service sentence only; a technical sentence passes the gate', async () => {
  for (const body of ['Bảo hành vĩnh viễn.', 'Giao hàng toàn quốc, bảo hành vĩnh viễn.', 'Đổi trả vĩnh viễn.', 'Hoàn tiền vĩnh viễn.']) await assertGateBlocks(body);
  for (const body of ['Nên mua nút thay thế có nỉ gắn liền để nỉ và nút bám chặt vĩnh viễn.', 'Bùi nhùi thép có thể làm hỏng vĩnh viễn cấu trúc bề mặt.']) {
    assert.deepEqual(await problems(body), [], body);
  }
});

test('a value the data writes passes a service sentence only through a claim holding every service word of its clause', async () => {
  // "7 ngày" is the value of "Đổi mới trong 7 ngày." only, "1 năm" of "Bảo hành 1 năm." only.
  for (const body of [
    'Đổi trả trong 7 ngày.',
    '- **Đổi trả trong 7 ngày.**',
    '## Đổi trả trong 7 ngày',
    '| A |\n|---|\n| Đổi trả trong 7 ngày. |',
    'Đổi\n\ntrả 7 ngày.',
    'Ghế bền, đổi trả trong 7 ngày.',
    'Hoàn tiền trong 7 ngày.',
    'Trả hàng trong 7 ngày.',
    'Giao hàng trong 7 ngày.',
    'Bảo hành 7 ngày.',
    'Đổi mới trong 1 năm.',
  ]) {
    await assertGateBlocks(body);
  }
  for (const body of ['Đổi hàng trong 1 tuần.', 'Đổi hàng trong 7 ngày.', 'Đổi mới trong 7 ngày.', 'Bảo hành 1 năm.', 'Bảo hành 12 tháng.', 'Kho mở cửa 8h–20h.', 'Tư vấn 8h–21h.', 'Ghế giá từ 130.000 đồng.']) {
    assert.deepEqual(await problems(body), [], body);
  }
});

/** Whether `lines` block the question `q` itself as a policy-claim. */
const blocksQuestion = (lines, q) => lines.some((l) => ruleOf(l) === 'policy-claim' && l.includes(`"${q}"`));

test('a policy question passes only when the next sentence, in the block or the next block, is a stated claim on its topic', async () => {
  const q = 'Bảo hành bao lâu?';
  // [body, faq]: no answer, an answer on another topic or with another value, or not right after.
  for (const [body, faq] of [
    [q],
    [`## ${q}`],
    [`- **${q}**`],
    [`| A |\n|---|\n| ${q} |`],
    [`${q} Đổi mới trong 7 ngày.`],
    [`${q} Bảo hành 2 năm.`],
    [`## ${q}\n\nĐổi mới trong 7 ngày.`],
    [`## ${q}\n\nMua ghế cho quán.\n\nBảo hành 1 năm.`],
    [`| Hỏi | Đáp |\n|---|---|\n| ${q} | Đổi mới trong 7 ngày. |`],
    [`- ${q}\n- Giao hàng toàn quốc.`],
    ['Mua ghế cho quán.', [{ q, a: 'Đổi mới trong 7 ngày.' }]],
    ['Mua ghế cho quán.', [{ q, a: 'Có, xem trang chính sách.' }]],
    ['Bảo hành 1 năm.', [{ q: 'Ghế nhựa có bền không?', a: 'Ghế nhựa đúc dùng được lâu.' }, { q, a: 'Xem bên dưới.' }]],
  ]) {
    const lines = await problems(body, { faq });
    assert.ok(blocksQuestion(lines, q), `${JSON.stringify([body, faq])} → ${JSON.stringify(lines)}`);
  }
  // Another policy phrase: unanswered, or answered by a claim on another topic.
  for (const [body, question] of [
    ['Đổi trả thế nào?', 'Đổi trả thế nào?'],
    ['Đổi trả thế nào? Đổi mới trong 7 ngày.', 'Đổi trả thế nào?'],
    ['Có được đổi mới không?', 'Có được đổi mới không?'],
    ['Có giảm giá không?', 'Có giảm giá không?'],
    ['Phí vận chuyển bao nhiêu?', 'Phí vận chuyển bao nhiêu?'],
    ['Có đặt cọc không?', 'Có đặt cọc không?'],
    ['Có giá sỉ không?', 'Có giá sỉ không?'],
    ['Giao hàng mất mấy ngày?', 'Giao hàng mất mấy ngày?'],
    ['## Giao hàng mất mấy ngày?\n\nBảo hành 1 năm.', 'Giao hàng mất mấy ngày?'],
  ]) {
    const lines = await problems(body);
    assert.ok(blocksQuestion(lines, question), `${body} → ${JSON.stringify(lines)}`);
  }
  // Answered right after by the claim, in the same block, the next block, cell, row, list item or FAQ answer.
  for (const [body, faq] of [
    [`## ${q}\n\nBảo hành 1 năm.`],
    [`${q} Bảo hành 1 năm.`],
    [`| Hỏi | Đáp |\n|---|---|\n| ${q} | Bảo hành 1 năm. |`],
    [`| Hỏi |\n|---|\n| ${q} |\n| Bảo hành 1 năm. |`],
    [`- ${q}\n- Bảo hành 1 năm.`],
    ['### Có được đổi mới không?\n\nĐổi mới trong 7 ngày.'],
    ['Mua ghế cho quán.', [{ q, a: 'Bảo hành 1 năm.' }]],
    // Questions on no policy.
    ['Chọn ghế nào cho quán nhỏ?'],
    ['## Ghế công-xôn là ghế gì?\n\nGhế có khung uốn liền.'],
    ['Mua ghế cho quán.', [{ q: 'Ghế nhựa có bền không?', a: 'Ghế nhựa đúc dùng được lâu.' }]],
  ]) {
    assert.deepEqual(await problems(body, { faq }), [], JSON.stringify([body, faq]));
  }
});

test('a question is a policy question only by a policy phrase of two words or more: a word inside another compound is no policy', async () => {
  // Questions of merged posts: "bảo vệ", "bảo dưỡng", "hoàn toàn", "thay đổi", "trao đổi", "vật tư",
  // "kho", "sẵn" and "mới trong" share a word with a service word or a claim anchor, not a phrase.
  for (const body of [
    'Vì sao inox tự phục hồi được lớp bảo vệ khi bị trầy?',
    'Lớp sơn tĩnh điện tại các góc khuất và mối hàn có được phủ kín hoàn toàn, không để lộ vết hở kim loại không?',
    'Inox 201 có giống hoàn toàn các mác crom-mangan mới trên thị trường không?',
    'Ghế sắt sơn tĩnh điện bị trầy sơn có tự bảo vệ như ghế inox không?',
    'Kho chứa tại quán bạn có đủ lối lăn xe đẩy cột ghế hay ưu tiên tiết kiệm mặt sàn để cất ghế gọn vào một chỗ?',
    'Chiều cao cửa kho và chỗ cất ở quán bạn có đủ thoáng cho một cột ghế xếp chồng đi qua thuận tiện không?',
    'Bộ ghế bạn định mua sẽ dùng hằng ngày cho khách tại quán hay chỉ cất kho chờ sự kiện và khu vực ngoài trời?',
    'Miếng nỉ lót chân ghế bảo vệ sàn: chọn loại nào và bảo dưỡng ra sao?',
    'Miếng nỉ dán chân ghế bảo vệ sàn khỏi hư hại nào?',
    'Chân ghế và chân bàn hiện tại đang để trống, đã gắn sẵn nút nhựa, nút vinyl, nút kim loại hay đang lắp bánh xe?',
    'Vì sao con số ước tính có thể thay đổi trên thực tế?',
    'Khi trừ bếp, quầy bar, nhà vệ sinh, kho và khu thu ngân khỏi tổng diện tích, phần diện tích phòng ăn thực của quán còn lại bao nhiêu?',
    'Trước khi đặt mua bàn ghế cho quán, bạn đang ưu tiên những điểm nào khi trao đổi với xưởng hoặc cửa hàng?',
    'Bạn đã xem lại nhãn thành phần của các chai nước tẩy rửa đang để tại kho quán chưa?',
    'Quán của bạn đã chuẩn bị sẵn khăn ẩm ở quầy để nhân viên kịp lau ngay khi thấy vết mực chưa?',
    'Quán đã có quy ước lau ngay khi phát hiện vết bẩn mới trong ca chưa?',
    'Trước khi mua vật tư hay mang ghế đi sửa, bạn đã thử kiểm tra từng vị trí trầy trên khung để phân loại vết xước nông và vùng đã lộ thép chưa?',
  ]) {
    assert.deepEqual(await problems(body), [], body);
    assert.deepEqual(await problems('Mua ghế cho quán.', { faq: [{ q: body, a: 'Tuỳ quán.' }] }), [], `FAQ: ${body}`);
  }
  // Known gap: a question whose only policy word is one service word passes ("hoàn" alone is also
  // "hoàn toàn", "đổi" alone "thay đổi"); a value in it is still checked (rule 4).
  for (const body of ['Hoàn tiền không?', 'Ship bao lâu?', 'Cọc bao nhiêu?', 'Kho ở đâu?']) {
    assert.deepEqual(await problems(body), [], body);
  }
});

test('a question mark after a space, a no-break space, a tab or several spaces, or a full-width one, still asks: the question is checked and the claim is not stated', async () => {
  // The API the gate calls: a policy question with a space before its mark is still a question.
  const claims = compileClaims(['Bảo hành 1 năm.']);
  assert.notDeepEqual(findUnansweredPolicyQuestions(['Bảo hành bao lâu ?'], claims), []);
  assert.notDeepEqual(findUnansweredPolicyQuestions(['Bảo hành bao lâu？'], claims), []);
  /** Asserts `body` is blocked as a policy-claim. */
  const blocked = async (body) => {
    const lines = await problems(body);
    assert.ok(lines.some((l) => ruleOf(l) === 'policy-claim'), `${JSON.stringify(body)} → ${JSON.stringify(lines)}`);
  };
  const marks = ['?', ' ?', '\u00a0?', '  ?', '\t?', '？', ' ？', '\u00a0？'];
  // A policy question alone, however its mark is written.
  for (const mark of marks) {
    await blocked(`Bảo hành bao lâu${mark}`);
    await blocked(`Đổi trả thế nào${mark}`);
    await blocked(`## Bảo hành bao lâu${mark}\n\nĐổi mới trong 7 ngày.`);
    // The claim asked as a question is not the claim, alone or after a policy question.
    await blocked(`Bảo hành 1 năm${mark}`);
    await blocked(`Bảo hành bao lâu?\n\nBảo hành 1 năm${mark}`);
    await blocked(`## Bảo hành bao lâu${mark}\n\nBảo hành 1 năm${mark}`);
    // Answered right after by the stated claim, in the next block or the same one.
    assert.deepEqual(await problems(`## Bảo hành bao lâu${mark}\n\nBảo hành 1 năm.`), [], `answered: ${JSON.stringify(mark)}`);
    assert.deepEqual(await problems(`Bảo hành bao lâu${mark} Bảo hành 1 năm.`), [], `answered in the block: ${JSON.stringify(mark)}`);
    // A question on no policy and the known one-word gap keep passing.
    assert.deepEqual(await problems(`Chọn ghế nào cho quán nhỏ${mark}`), [], `no policy: ${JSON.stringify(mark)}`);
    assert.deepEqual(await problems(`Hoàn tiền không${mark}`), [], `known gap: ${JSON.stringify(mark)}`);
  }
  assert.deepEqual(await problems('Bảo hành bao lâu?\n\nBảo hành 1 năm.'), []);
  assert.deepEqual(await problems('Mua ghế cho quán.', { faq: [{ q: 'Bảo hành bao lâu ?', a: 'Bảo hành 1 năm.' }] }), []);
  const lines = await problems('Mua ghế cho quán.', { faq: [{ q: 'Bảo hành bao lâu ？', a: 'Xem bên dưới.' }] });
  assert.ok(lines.some((l) => ruleOf(l) === 'policy-claim'), JSON.stringify(lines));
});

test('an ellipsis or another end mark before the question mark, glued or spaced, still asks: the question is checked and the claim is not stated', async () => {
  // The API the gate calls: "…" spaced from the word and from "?" is still a question.
  const claims = compileClaims(['Bảo hành 1 năm.']);
  assert.notDeepEqual(findUnansweredPolicyQuestions(['Bảo hành bao lâu … ?'], claims), []);
  assert.notDeepEqual(findUnansweredPolicyQuestions(['Bảo hành bao lâu... ?'], claims), []);
  /** Asserts `body` is blocked as a policy-claim. */
  const blocked = async (body) => {
    const lines = await problems(body);
    assert.ok(lines.some((l) => ruleOf(l) === 'policy-claim'), `${JSON.stringify(body)} → ${JSON.stringify(lines)}`);
  };
  const marks = [];
  for (const dots of ['…', '...', '..']) {
    for (const before of ['', ' ', '\u00a0']) {
      for (const after of ['', ' ', '\u00a0']) {
        for (const q of ['?', '？']) marks.push(`${before}${dots}${after}${q}`);
      }
    }
  }
  marks.push(' ?!', ' !?', ' ??', '!?', ' ？！', ' ！？', '？？', ' ? !', '… ?!');
  for (const mark of marks) {
    await blocked(`Bảo hành bao lâu${mark}`);
    await blocked(`Đổi trả thế nào${mark}`);
    await blocked(`Bảo hành bao lâu${mark} Đổi mới trong 7 ngày.`);
    await blocked(`## Bảo hành bao lâu${mark}\n\nĐổi mới trong 7 ngày.`);
    // The claim asked as a question is not the claim, alone or after a policy question.
    await blocked(`Bảo hành 1 năm${mark}`);
    await blocked(`## Bảo hành bao lâu?\n\nBảo hành 1 năm${mark}`);
    await blocked(`Bảo hành bao lâu? Bảo hành 1 năm${mark}`);
    // Answered right after by the stated claim, in the next block or the same one.
    assert.deepEqual(await problems(`## Bảo hành bao lâu${mark}\n\nBảo hành 1 năm.`), [], `answered: ${JSON.stringify(mark)}`);
    assert.deepEqual(await problems(`Bảo hành bao lâu${mark} Bảo hành 1 năm.`), [], `answered in the block: ${JSON.stringify(mark)}`);
    // A question on no policy and the known one-word gap keep passing.
    assert.deepEqual(await problems(`Chọn ghế nào cho quán nhỏ${mark}`), [], `no policy: ${JSON.stringify(mark)}`);
    assert.deepEqual(await problems(`Hoàn tiền không${mark}`), [], `known gap: ${JSON.stringify(mark)}`);
  }
  // The cases of the review, word for word.
  await blocked('Bảo hành bao lâu … ?');
  await blocked('Bảo hành bao lâu... ?');
  await blocked('Bảo hành bao lâu… ?');
  await blocked('Bảo hành 1 năm … ?');
  await blocked('## Bảo hành bao lâu?\n\nBảo hành 1 năm … ?');
  await blocked('Bảo hành bao lâu … ? Đổi mới trong 7 ngày.');
  const lines = await problems('Mua ghế cho quán.', { faq: [{ q: 'Bảo hành bao lâu … ？', a: 'Xem bên dưới.' }] });
  assert.ok(lines.some((l) => ruleOf(l) === 'policy-claim'), JSON.stringify(lines));
  assert.deepEqual(await problems('Mua ghế cho quán.', { faq: [{ q: 'Bảo hành bao lâu … ?', a: 'Bảo hành 1 năm.' }] }), []);
  // An ellipsis with no question mark is no question: the claim before it is stated.
  assert.deepEqual(await problems('## Bảo hành bao lâu?\n\nBảo hành 1 năm.'), []);
  assert.deepEqual(await problems('Bảo hành bao lâu?\n\nBảo hành 1 năm.'), []);
  assert.deepEqual(await problems('Bảo hành bao lâu? Bảo hành 1 năm …'), []);
});

test('no regression: the sentences of the PR #48 review table keep their result', async () => {
  // B01–B07 and the owner's variants: blocked.
  for (const body of [
    'Giao hàng 8-22h.', 'Giao hàng 8h đến 22h.', 'Kho mở cửa 8h, đóng cửa trước 20h.', 'Kho mở cửa 8h, nghỉ đến 20h.', 'Tư vấn 8h, không đến 21h.', 'Kho mở cửa 8h. Không nhận khách trước 20h.',
    'Đổi trả trong 30 ngày.', 'Bảo hành vĩnh viễn.',
    'Giao hàng trong 48h.', 'Tiền cọc 500.000₫.', 'Tiền cọc 50 phần trăm.', 'Tiền cọc 500.000 đ.', 'Tiền cọc 30%.',
    'Đổi trả, trong 30 ngày.', 'Shop ship trong 30 ngày.', 'Vận chuyển trong 30 ngày.', 'Giao trong 24 giờ.', 'Hoàn tiền 100%.',
    'Giao trong 2 tuần.', 'Đổi mới trong ba ngày.', 'Giao trong vòng hai ngày.', 'Cọc 1tr.', 'Cọc 1 triệu.', 'Giảm 10%.', 'Miễn cước 5km.', 'Bảo hành 24 tháng.',
    'Giá vận chuyển 130.000 đồng.', 'Giá cước 130.000 đồng.', 'Giá giao hàng 130.000 đồng.', 'Giá lắp đặt 130.000 đồng.', 'Phí ship 130.000 đồng.', 'Cước 130.000 đồng.', 'Tiền cọc 130.000 đồng.',
    'Giao trong 48 h.', 'Giao hàng trong 24 h.', 'Giao hàng trong 48 giờ.',
  ]) {
    await assertGateBlocks(body);
  }
  // Passed then, pass now.
  for (const body of [
    'Bảo hành 1 năm.', 'Đổi mới trong 7 ngày.', 'Giao hàng toàn quốc.', 'Giá từ 55.000 đồng.', 'Giá từ 130.000 đồng.', 'Ghế giá từ 130.000 đồng.', 'Ghế cao 45 cm.',
    'Năm 1926 Mart Stam thiết kế ghế Cantilever.', 'Nên mua nút thay thế có nỉ gắn liền để nỉ và nút bám chặt vĩnh viễn.', 'Bùi nhùi thép có thể làm hỏng vĩnh viễn cấu trúc bề mặt.', 'Kho mở cửa 8h–20h.', 'Giao lắp tận nhà.',
  ]) {
    assert.deepEqual(await problems(body), [], body);
  }
});

/** Every post of the repo as the build loads it, published (`draft: false`). */
async function publishedRepoPosts() {
  const names = readdirSync('src/content/blog').filter((f) => f.endsWith('.md'));
  return Promise.all(names.map(async (name) => {
    const { frontmatter, body } = parsePost(readFileSync(`src/content/blog/${name}`, 'utf8'));
    return { id: frontmatter.slug, filePath: `src/content/blog/${name}`, rendered: { html: await renderMarkdown(body) }, data: blogPostSchema.parse({ ...frontmatter, draft: false }) };
  }));
}

/** Problem lines of the selection of `entries` against the catalog, empty when all are built. */
function selectionProblems(entries) {
  try {
    selectPublishedPosts(entries, { models: MODELS, matcher: fab });
    return [];
  } catch (error) {
    return error.message.split('\n').slice(1).map((line) => line.trim());
  }
}

test('the posts on "vĩnh viễn" in a technical sentence pass the gate once published', async () => {
  const entries = await publishedRepoPosts();
  for (const slug of ['mieng-ni-lot-chan-ghe-bao-ve-san', 've-sinh-ghe-nhua-pp-quan-cafe']) {
    const entry = entries.find((e) => e.data.slug === slug);
    assert.ok(entry, `positive control: ${slug} is in the repo`);
    assert.deepEqual(selectionProblems([entry]), [], slug);
  }
});

test('every post of the repo, published, passes the gate the build runs: the gate blocks no sentence of a merged post', async () => {
  const entries = await publishedRepoPosts();
  assert.ok(entries.length > 0, 'positive control: the repo has blog posts');
  assert.deepEqual(selectionProblems(entries), []);
});
