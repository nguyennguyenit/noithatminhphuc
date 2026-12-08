// Regressions of PR #83 found by QA (comment 7502933716, head 6e52a8a): shop voice let through a
// price or fee called "tham khảo" and a policy sentence with no number that the data's claims
// contradict. Each test below failed on 6e52a8a. Same path as the build: selectPublishedPosts on
// the body rendered by the build's Markdown pipeline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as fab from './helpers/fabricated-content.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import { blogPostSchema } from '../src/lib/blog/schema.ts';
import { selectPublishedPosts } from '../src/lib/blog/select-posts.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { parseSnapshot } from '../src/lib/catalog/snapshot.ts';

const MODELS = groupCatalog(parseSnapshot(readFileSync(new URL('../src/data/catalog-snapshot.json', import.meta.url), 'utf8')).variations).models;
const FILE = 'src/content/blog/bai-kiem-thu-cong.md';
const DATA = {
  title: 'Bài kiểm thử cổng nội dung',
  description: 'Bài chỉ dùng trong kiểm thử cổng nội dung.',
  slug: 'bai-kiem-thu-cong',
  intent: 'informational',
  sources: ['https://www.noithatminhphuc.com/san-pham/ghe-cafe/'],
};

/** Problem lines of the selection of one post with `body`, empty when it is selected. */
async function problems(body, { models = MODELS } = {}) {
  const entry = { id: DATA.slug, filePath: FILE, rendered: { html: await renderMarkdown(body) }, data: blogPostSchema.parse({ ...DATA, draft: false }) };
  try {
    selectPublishedPosts([entry], { models, matcher: fab });
    return [];
  } catch (error) {
    return error.message.split('\n').slice(1).map((line) => line.trim());
  }
}
const ruleOf = (line) => line.slice(FILE.length + 2).split(' ')[0];
const rules = (lines) => lines.map(ruleOf);

test('B01: a price called "tham khảo" is blocked in a later sentence of a shop-voice paragraph, which does not name the shop itself', async () => {
  const blocked = await problems('Minh Phúc bán bàn ghế cafe. Giá bán tại đây chỉ 99.000đ, mức tham khảo.', { models: [] });
  assert.ok(rules(blocked).includes('policy-number'), JSON.stringify(blocked));
  // "Tham khảo" does not exempt a price in shop voice, even in a sentence about no one; as trade knowledge the same sentence passes.
  assert.ok(rules(await problems('Minh Phúc bán bàn ghế cafe. Bộ bàn ghế mini giá tham khảo 400.000–900.000 đồng.', { models: [] })).includes('policy-number'));
  assert.deepEqual(await problems('Nhiều nơi bán ghi: Giá bán chỉ 99.000đ, mức tham khảo.', { models: [] }), []);
  assert.deepEqual(await problems('Bộ bàn ghế mini giá tham khảo 400.000–900.000 đồng.', { models: [] }), []);
});

test('B02: a fee or a refund called "tham khảo" is a policy number, not a market price', async () => {
  for (const sentence of ['Phí đổi trả tham khảo 500.000đ.', 'Phí hoàn tiền thị trường 300.000đ.', 'Phí bảo hành tham khảo 200.000đ.', 'Hoàn tiền tham khảo 500.000đ.']) {
    const lines = await problems(`Minh Phúc có chính sách bảo hành. ${sentence}`, { models: [] });
    assert.ok(rules(lines).includes('policy-number'), `${sentence} → ${JSON.stringify(lines)}`);
  }
  // Another seller's fee stays trade knowledge.
  assert.deepEqual(await problems('Nhiều nơi bán ghi: Phí đổi trả tham khảo 500.000đ.', { models: [] }), []);
});

test('B03: a shop-voice sentence with no number that contradicts a claim of the data is blocked', async () => {
  for (const sentence of ['Mọi đơn đều cần đặt cọc.', 'Đơn nào cũng cần đặt cọc trước khi sản xuất.', 'Tất cả đơn hàng đều phải đặt cọc.']) {
    const lines = await problems(`Minh Phúc bán bàn ghế cafe. ${sentence}`);
    assert.ok(rules(lines).includes('policy-claim'), `${sentence} → ${JSON.stringify(lines)}`);
    // The same words as trade knowledge, and the claim in its own or in a consistent wording, pass.
    assert.deepEqual(await problems(`Nhiều nơi bán ghi: ${sentence}`), [], `trade knowledge: ${sentence}`);
  }
  for (const sentence of ['Chỉ đơn lớn hoặc đơn đặt riêng mới cần đặt cọc.', 'Đơn nhỏ không cần đặt cọc.', 'Đơn nhỏ không cần đặt cọc, đơn đặt riêng thì có.', 'Không phải mọi đơn đều cần đặt cọc.', 'Minh Phúc có cần đặt cọc cho mọi đơn không?']) {
    assert.deepEqual(await problems(`Minh Phúc bán bàn ghế cafe. ${sentence}`), [], sentence);
  }
});

// Known holes and a known false block, pinned as they are (decision of Trà, comment 7504957516 on PR
// #83: stop patching the rules per Vietnamese wording; the gate is a safety net, every post stays a
// draft until the owner approves it). These tests record the CURRENT behaviour. If someone changes
// the gate, the test fails and both lists have to be reviewed on purpose.

test('B05 (known hole): a shop-voice deposit sentence that widens the limited claim is NOT blocked in these wordings', async () => {
  for (const sentence of [
    'Minh Phúc yêu cầu mọi đơn không phân biệt lớn nhỏ đều phải đặt cọc.',
    'Minh Phúc yêu cầu mọi đơn, kể cả đơn nhỏ, phải đặt cọc.',
  ]) {
    // Known hole: the sentence is wrong (the data says only large or custom orders need a deposit) and the gate lets it through.
    assert.deepEqual(await problems(sentence), [], `known hole no longer leaks, review: ${sentence}`);
  }
  // Must still pass: the negated widening says what the data says.
  assert.deepEqual(await problems('Không phải mọi đơn đều cần đặt cọc.'), []);
  assert.deepEqual(await problems('Minh Phúc bán bàn ghế cafe. Không phải mọi đơn đều cần đặt cọc.'), []);
});

test('N05 (known false block): a correct deposit sentence limited to custom orders is blocked', async () => {
  for (const sentence of [
    'Minh Phúc: mọi đơn đặt riêng đều cần đặt cọc.',
    'Minh Phúc: đơn lớn hoặc đơn đặt riêng đều cần đặt cọc.',
  ]) {
    // Known false block, accepted: blocking a correct sentence is the safe error; the writer rewrites the sentence.
    const lines = await problems(sentence);
    assert.ok(rules(lines).includes('policy-claim'), `known false block no longer blocked, review: ${sentence} → ${JSON.stringify(lines)}`);
  }
});
