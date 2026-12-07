// What the shop's policy lets a published post say (src/lib/blog/policy-claims.ts through the
// content gate): where a post speaks for the shop, a policy value the data does not write, a price
// that is neither a catalog price nor a market reference, and what the shop says it does not have
// are blocked; the claims in any wording with the data's values pass; the same sentences as trade
// knowledge (with a subject of their own) pass. Every case runs through selectPublishedPosts, the function the build calls, on
// the body rendered by the build's Markdown pipeline. Claim sentences come from the JSON.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as fab from './helpers/fabricated-content.mjs';
import { parsePost } from './helpers/blog-fixtures.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import { blogPostSchema } from '../src/lib/blog/schema.ts';
import { selectPublishedPosts } from '../src/lib/blog/select-posts.ts';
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
/** `sentence` where the post speaks for the shop: after a sentence naming it, in the same paragraph. */
const shop = (sentence) => `Nội Thất Minh Phúc bán bàn ghế cafe. ${sentence}`;

/** `sentence` as trade knowledge: what other sellers write, so it has a subject and is no bare term. */
const trade = (sentence) => `Nhiều nơi bán ghi: ${sentence}`;

/** Asserts `sentence` is blocked by `rule` in shop voice (naming `claim` when given) and passes as trade knowledge. */
async function assertShopOnly(sentence, rule, claim) {
  const lines = await problems(shop(sentence));
  assert.ok(lines.some((l) => ruleOf(l) === rule && (!claim || l.endsWith(`(src/data/shop-policy.json: "${claim}")`))), `${rule}: ${JSON.stringify(sentence)} → ${JSON.stringify(lines)}`);
  assert.deepEqual(await problems(trade(sentence)), [], `trade knowledge: ${sentence}`);
}
async function assertShopPasses(sentence, options) {
  assert.deepEqual(await problems(shop(sentence), options), [], sentence);
}

test('every claim of src/data/shop-policy.json passes as written, anywhere in a post and in shop voice', async () => {
  for (const claim of CLAIMS) {
    for (const body of [claim, `- ${claim}`, `## ${claim.replace(/\.$/u, '')}`, `| Chính sách |\n|---|\n| ${claim} |`, shop(claim), `## Nội Thất Minh Phúc\n\n${claim}`]) {
      assert.deepEqual(await problems(body), [], body);
    }
  }
  await assertShopPasses(CLAIMS.join(' '));
});

test('the claims in a writer\'s own words pass when their values are the data\'s, in any notation', async () => {
  for (const sentence of [
    'Chúng tôi tư vấn chọn mẫu và giao hàng toàn quốc từ hai xưởng.',
    'Bán và giao hàng toàn quốc, có kho miền Nam và miền Bắc để chọn điểm xuất gần bạn.',
    'Sản phẩm được bảo hành 1 năm, lỗi do sản xuất được đổi mới trong 7 ngày.',
    'Bảo hành 12 tháng cho lỗi sản xuất.',
    'Đổi trả trong vòng 7 ngày nếu hàng lỗi do sản xuất, sửa chữa trong vòng 1 năm, phí vận chuyển do khách thanh toán.',
    'Đổi hàng trong 1 tuần.',
    'Kho mở cửa 8 giờ đến 20 giờ, tư vấn qua Zalo 8h–21h.',
    'Kho mở cửa 8 giờ sáng đến 8 giờ tối.',
    'Hỗ trợ thanh toán khi nhận hàng (COD), được kiểm hàng rồi mới nhận.',
    'Hàng lắp sẵn, nhận về dùng ngay; đơn nhỏ không cần đặt cọc.',
    'Xưởng ở Vĩnh Lộc B, Bình Chánh (TP.HCM).',
    // No policy value: sizes, counts and grades are never compared.
    'Bàn rộng 120 cm, khung inox 304, bộ 4 ghế cho quán 20 chỗ.',
    'Bảo dưỡng định kỳ 6 tháng một lần giúp ghế bền hơn.',
  ]) {
    await assertShopPasses(sentence);
  }
});

test('in shop voice a policy value the data does not write is blocked, naming the claim or the service word; as trade knowledge it passes', async () => {
  // A number next to a claim's own words: `policy-claim`, with the claim (or the policy page title).
  for (const [sentence, claim] of [
    ['Bảo hành 2 năm.', 'Bảo hành 1 năm.'],
    ['Bảo hành 24 tháng.', 'Bảo hành 1 năm.'],
    ['Bảo hành hai mươi năm.', 'Bảo hành 1 năm.'],
    ['Đổi mới trong 30 ngày.', 'Đổi mới trong 7 ngày.'],
    ['Tiền cọc 30%.', 'Chỉ đơn lớn hoặc đơn đặt riêng mới cần đặt cọc.'],
    ['Đặt cọc 500.000đ.', 'Chỉ đơn lớn hoặc đơn đặt riêng mới cần đặt cọc.'],
    ['Giao hàng trong 3 ngày.', 'Chính sách giao hàng'],
    ['Kho mở cửa 7h–22h.', 'Kho mở cửa 8h–20h.'],
    ['Tư vấn 7h–22h.', 'Tư vấn 8h–21h.'],
    ['Showroom mở lúc 9h.', 'Không có showroom.'],
  ]) {
    await assertShopOnly(sentence, 'policy-claim', claim);
  }
  // A value in a sentence with a shop service word: `policy-number`.
  for (const sentence of [
    'Đổi trả trong 30 ngày.', 'Đổi trả, trong 30 ngày.', 'Đổi trả trong mười lăm ngày.', 'Hoàn tiền 100%.', 'Giao trong 24 giờ.', 'Giao hàng trong 48h.',
    'Giao trong 2 tuần.', 'Giao hàng lúc 8 giờ.', 'Cọc 1tr.', 'Cọc năm trăm nghìn.', 'Giảm 10% cho đơn đầu.', 'Miễn cước 5km.', 'Phí lắp đặt 50k.', 'Nhận ưu đãi 10% khi mua 4 ghế.',
  ]) {
    await assertShopOnly(sentence, 'policy-number');
  }
  // Every claim with a number, written with other numbers.
  const numbered = CLAIMS.filter((c) => /\d/u.test(c));
  assert.ok(numbered.length > 0, 'positive control: the data has claims with numbers');
  for (const claim of numbered) await assertShopOnly(claim.replace(/\d+/gu, (d) => String(Number(d) + 1)), 'policy-claim', claim);
});

test('bare terms: a sentence with no subject that opens with a policy term and a number the data does not write is blocked anywhere', async () => {
  for (const [sentence, claim] of [['Đặt cọc 30%.', 'Chỉ đơn lớn hoặc đơn đặt riêng mới cần đặt cọc.'], ['Bảo hành 2 năm.', 'Bảo hành 1 năm.'], ['Giao hàng trong 3 ngày.', 'Chính sách giao hàng']]) {
    for (const body of [sentence, `Bài viết về ghế. ${sentence}`, `## ${sentence.replace(/\.$/u, '')}`, `${sentence} Đó là cam kết của Minh Phúc.`]) {
      const lines = await problems(body);
      assert.ok(lines.some((l) => ruleOf(l) === 'policy-claim' && l.endsWith(`(src/data/shop-policy.json: "${claim}")`)), `${JSON.stringify(body)} → ${JSON.stringify(lines)}`);
    }
  }
  // A subject, a question, or a place whose subject is the line above, the row or the question.
  for (const body of [
    'Nhiều xưởng bảo hành 2 năm cho khung nhôm.', 'Bảo hành 12 tháng có đủ không?', 'Cọc mặt bằng 3 tháng là mức thường gặp.',
    'Nhiều xưởng cam kết:\n\n- Bảo hành 2 năm\n- Đặt cọc 30%', '| Bên bán | Cam kết |\n|---|---|\n| Xưởng khác | Bảo hành 5 năm |',
  ]) {
    assert.deepEqual(await problems(body), [], body);
  }
  assert.deepEqual(await problems('Bài viết.', { faq: [{ q: 'Ghế sắt thường được bảo hành bao lâu?', a: 'Bảo hành 6–12 tháng tuỳ nơi bán.' }] }), []);
});

test('a value of the data passes a service sentence only on its own topic', async () => {
  // The exchange period is not a warranty, a refund or a delivery time; the warranty period is not an exchange period.
  for (const sentence of ['Bảo hành 7 ngày.', 'Hoàn tiền trong 7 ngày.', 'Giao hàng trong 7 ngày.', 'Đổi trả trong 1 năm.', 'Giao hàng lúc 8 giờ.']) {
    await assertShopOnly(sentence, 'policy-number');
  }
  for (const sentence of ['Đổi trả trong 7 ngày.', 'Bảo hành 1 năm, đổi mới trong 7 ngày.', 'Lỗi sản xuất được đổi trong 7 ngày, sửa chữa trong 1 năm.']) {
    await assertShopPasses(sentence);
  }
});

test('what the shop says it does not have is blocked without a negation, and passes with one', async () => {
  for (const [sentence, claim] of [
    ['Có showroom ở Hà Nội.', 'Không có showroom.'],
    ['Mời bạn ghé xem, có showroom tại quận 1.', 'Không có showroom.'],
    ['Có giá sỉ cho quán.', 'Một giá cho mọi đơn, không có giá sỉ.'],
    ['Mua từ 10 ghế được giá sỉ.', 'Một giá cho mọi đơn, không có giá sỉ.'],
  ]) {
    await assertShopOnly(sentence, 'policy-claim', claim);
  }
  for (const sentence of [
    'Không có showroom, khách ghé xưởng xem hàng và nên gọi trước.', 'Chúng tôi chưa có showroom.',
    'Bán giá xưởng cố định, không có giá sỉ.', 'Bán một giá, không phân biệt giá sỉ hay lẻ.',
    // A question affirms nothing: an FAQ may ask it.
    'Shop có showroom không? Không, khách ghé xưởng xem hàng.',
  ]) {
    await assertShopPasses(sentence);
  }
  assert.deepEqual(await problems('Bài viết.', { faq: [{ q: 'Minh Phúc có showroom không?', a: 'Không, khách ghé xưởng xem hàng và nên gọi trước.' }] }), []);
  // "không chỉ" denies nothing.
  assert.ok((await problems('Minh Phúc không chỉ có showroom mà còn có xưởng.')).some((l) => ruleOf(l) === 'policy-claim'));
});

test('in shop voice a price passes when it is a catalog price of the build or a market reference price', async () => {
  const price = MODELS[0].priceFrom;
  const written = price.toLocaleString('de-DE');
  assert.ok(MODELS.length > 0 && price > 0, 'positive control: the snapshot has priced models');
  for (const sentence of [`Giá từ ${written} đồng.`, `Ghế ${MODELS[0].title} giá từ ${written}đ, bảo hành 1 năm.`, `Ghế giá từ ${written} đồng, chân sắt sơn tĩnh điện.`]) {
    await assertShopPasses(sentence);
  }
  const prices = new Set(MODELS.flatMap((m) => [m.priceFrom, ...m.options.map((o) => o.priceFrom)]));
  let other = price + 1000;
  while (prices.has(other)) other += 1000;
  // Another sum, or the catalog sum as a deposit or a fee.
  for (const sentence of [`Giá từ ${other.toLocaleString('de-DE')} đồng.`, `Giá chỉ ${other / 1000}k.`, `Tiền cọc ${written} đồng.`, `Phí ship ${written}đ.`]) {
    await assertShopOnly(sentence, 'policy-number');
  }
  // The same real price is blocked when the catalog does not have it.
  assert.ok((await problems(shop(`Giá từ ${written} đồng.`), { models: [] })).some((l) => ruleOf(l) === 'policy-number'));
  // A market reference price: any sum, as long as the sentence says so and is about no delivery, installation or deposit.
  for (const sentence of ['Bộ bàn ghế mini giá tham khảo 400.000–900.000 đồng.', 'Giá thị trường của ghế xếp khoảng 250.000đ.']) {
    await assertShopPasses(sentence, { models: [] });
  }
  for (const sentence of ['Phí ship tham khảo 200.000đ.', 'Tiền cọc thị trường 1 triệu.', 'Giá tham khảo, đổi trả 30 ngày.']) {
    await assertShopOnly(sentence, 'policy-number');
  }
  // A price the shop gives as its own is no market reference, whatever the sentence calls it.
  assert.ok((await problems('Minh Phúc bán ghế giá tham khảo 99.000đ.', { models: [] })).some((l) => ruleOf(l) === 'policy-number'));
});

test('a frontmatter FAQ naming the shop is shop voice, question and answer; one about the trade is not', async () => {
  const blocked = await problems('Bài viết.', { faq: [{ q: 'Minh Phúc bảo hành bao lâu?', a: 'Bảo hành 2 năm cho khung.' }] });
  assert.ok(blocked.some((l) => ruleOf(l) === 'policy-claim' && l.endsWith('(src/data/shop-policy.json: "Bảo hành 1 năm.")')), JSON.stringify(blocked));
  assert.deepEqual(await problems('Bài viết.', { faq: [{ q: 'Minh Phúc bảo hành bao lâu?', a: 'Bảo hành 1 năm cho lỗi sản xuất.' }] }), []);
  assert.deepEqual(await problems('Bài viết.', { faq: [{ q: 'Ghế sắt thường được bảo hành bao lâu?', a: 'Tuỳ nơi bán, phổ biến 6–12 tháng cho khung.' }] }), []);
});

test('drafts skip the gate: a draft with claims outside the data and a placeholder is not built and fails nothing', async () => {
  assert.deepEqual(await problems('Shop bảo hành 2 năm. Shop có giá sỉ. [CẦN XÁC NHẬN: phí]', { draft: true }), []);
  assert.notDeepEqual(await problems('Shop bảo hành 2 năm. Shop có giá sỉ. [CẦN XÁC NHẬN: phí]'), [], 'positive control: the same post, published, fails');
});

test('every post of the repo, published, passes the gate the build runs', async () => {
  const posts = readdirSync('src/content/blog').filter((f) => f.endsWith('.md'));
  assert.ok(posts.length > 0, 'positive control: the repo has blog posts');
  const entries = await Promise.all(posts.map(async (name) => {
    const { frontmatter, body } = parsePost(readFileSync(`src/content/blog/${name}`, 'utf8'));
    return { id: frontmatter.slug, filePath: `src/content/blog/${name}`, rendered: { html: await renderMarkdown(body) }, data: blogPostSchema.parse({ ...frontmatter, draft: false }) };
  }));
  assert.equal(selectPublishedPosts(entries, { models: MODELS, matcher: fab }).length, posts.length);
});
