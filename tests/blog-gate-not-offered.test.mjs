// The list of services the shop does not offer (`notOffered`, optional in src/data/shop-policy.json,
// read by notOfferedServices() of src/lib/shop-policy/shop-policy.ts) and the gate rule that reads it
// (`policy-not-offered`, src/lib/blog/policy-claims.ts). The real data lists one service, the
// showroom the shop does not have, as invitations to visit it. The longer list below is a fixture
// of this file only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as fab from './helpers/fabricated-content.mjs';
import { parsePost } from './helpers/blog-fixtures.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import raw from '../src/data/shop-policy.json' with { type: 'json' };
import { checkPublishedPost, formatGateIssues } from '../src/lib/blog/content-gate.ts';
import * as shopPolicy from '../src/lib/shop-policy/shop-policy.ts';

const FILE = 'src/content/blog/bai-kiem-thu-cong.md';
const FRONTMATTER = ['Bài kiểm thử cổng nội dung', '', 'Bài chỉ dùng trong kiểm thử cổng nội dung.'];
const FIXTURE = [
  { id: 'showroom', phrases: ['showroom', 'phòng trưng bày'] },
  { id: 'giao-lap', phrases: ['giao lắp', 'giao và lắp', 'lắp đặt'] },
  { id: 'dong-kiem', phrases: ['đồng kiểm'] },
  { id: 'hoan-tien', phrases: ['hoàn tiền', 'đổi trả'] },
];

/** Issues of checkPublishedPost on `body`; `options` as the build would pass them, or with a list. */
async function issues(body, options = {}) {
  return checkPublishedPost({ file: FILE, html: await renderMarkdown(body), frontmatter: FRONTMATTER }, fab, options);
}

test('the data lists the showroom as not offered, notOfferedServices() reads it, and the policy pages do not change with a list', () => {
  assert.deepEqual(raw.notOffered.map((s) => s.id), ['showroom']);
  assert.deepEqual(shopPolicy.notOfferedServices(), raw.notOffered);
  const { notOffered: _, ...noList } = structuredClone(raw);
  assert.deepEqual(shopPolicy.parseShopPolicy(noList).notOffered, [], 'the field is optional');
  const withList = shopPolicy.parseShopPolicy({ ...noList, notOffered: FIXTURE });
  assert.deepEqual(withList.notOffered, FIXTURE);
  for (const topic of Object.keys(raw.pages)) {
    assert.deepEqual(shopPolicy.buildPolicyPage(withList, topic), shopPolicy.buildPolicyPage(shopPolicy.parseShopPolicy(noList), topic), topic);
  }
});

test('a bad list is rejected, naming the field', () => {
  for (const [notOffered, message] of [
    [[{ id: 'Showroom', phrases: ['showroom'] }], /notOffered\.0\.id: lower-case kebab-case/],
    [[{ id: 'showroom', phrases: [] }], /notOffered\.0\.phrases/],
    [[{ id: 'showroom', phrases: [' showroom'] }], /notOffered\.0\.phrases\.0: one line without surrounding whitespace/],
    [[{ id: 'showroom', phrases: ['123'] }], /notOffered\.0\.phrases\.0: at least one letter/],
    [[{ id: 'showroom', phrases: ['showroom'] }, { id: 'showroom', phrases: ['phòng trưng bày'] }], /notOffered\.1\.id: id "showroom" listed twice/],
    [[{ id: 'showroom', phrases: ['showroom'], note: 'x' }], /notOffered\.0: Unrecognized key/],
  ]) {
    assert.throws(() => shopPolicy.parseShopPolicy({ ...structuredClone(raw), notOffered }), message, JSON.stringify(notOffered));
  }
});

test('the data\'s list blocks an invitation to a showroom anywhere in a post, and nothing else; an empty list blocks nothing', async () => {
  for (const [body, match] of [['Mời anh chị ghé showroom để ngồi thử.', 'ghé showroom'], ['Xem mẫu tại Showroom Minh Phúc.', 'Showroom Minh Phúc'], ['- Địa chỉ showroom: Bình Chánh', 'Địa chỉ showroom']]) {
    assert.deepEqual((await issues(body)).filter((i) => i.rule === 'policy-not-offered').map((i) => [i.match, i.claim]), [[match, 'showroom']], body);
    assert.ok(!(await issues(body, { notOffered: [] })).some((i) => i.rule === 'policy-not-offered'), body);
  }
  const posts = readdirSync('src/content/blog').filter((f) => f.endsWith('.md')).map((name) => parsePost(readFileSync(`src/content/blog/${name}`, 'utf8')).body);
  assert.ok(posts.length > 0, 'positive control: the repo has blog posts');
  // The claim itself, the trade's showrooms, the other services of the fixture, every post of the repo.
  for (const body of ['Không có showroom.', 'Nhiều hãng lớn có showroom ở trung tâm thành phố.', 'Giao lắp tận quán.', 'Đồng kiểm với shipper.', 'Hoàn tiền nếu không vừa ý.', ...posts]) {
    assert.ok(!(await issues(body)).some((i) => i.rule === 'policy-not-offered'), body.slice(0, 60));
  }
});

test('with a list, a sentence holding one of its phrases is blocked, naming the phrase and the id; a stated claim and a phrase cut between blocks are not', async () => {
  for (const [body, match, id] of [
    ['Ghé showroom để ngồi thử.', 'showroom', 'showroom'],
    ['Có phòng trưng bày tại Bình Dương.', 'phòng trưng bày', 'showroom'],
    ['Shop có show<span>room</span>.', 'showroom', 'showroom'],
    ['Giao lắp tận quán.', 'Giao lắp', 'giao-lap'],
    ['Shop giao, lắp bàn ghế.', 'giao, lắp', 'giao-lap'],
    ['- Giao và lắp trong ngày.', 'Giao và lắp', 'giao-lap'],
    ['## Đồng kiểm với shipper', 'Đồng kiểm', 'dong-kiem'],
    ['| A |\n|---|\n| Hoàn tiền nếu không vừa ý. |', 'Hoàn tiền', 'hoan-tien'],
    ['Đổi trả dễ dàng.', 'Đổi trả', 'hoan-tien'],
    ['Shop không có showroom.', 'showroom', 'showroom'],
  ]) {
    const found = (await issues(body, { notOffered: FIXTURE })).filter((i) => i.rule === 'policy-not-offered');
    assert.deepEqual(found.map((i) => [i.match, i.claim]), [[match, id]], body);
    assert.match(formatGateIssues(found)[0], new RegExp(`policy-not-offered "${match}" in: .*\\(src/data/shop-policy\\.json notOffered: "${id}"\\)$`, 'u'));
  }
  for (const body of ['Không có showroom.', 'Giao\n\nlắp tận quán.', 'Giao. Lắp tận quán.', 'Bảo hành 1 năm.', 'Giao hàng toàn quốc.']) {
    assert.deepEqual((await issues(body, { notOffered: FIXTURE })).map((i) => i.rule), [], body);
  }
});
