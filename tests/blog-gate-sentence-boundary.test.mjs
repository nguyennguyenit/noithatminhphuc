// Where the blog content gate (checkPublishedPost through selectPublishedPosts, the function the
// build calls) ends a sentence, and whether that sentence is a question, as one generated table:
// every end mark (". ? ! … ... ？") alone or two in a row, with or without a space before, between
// and after them, then each kind of follower (none, a word in upper or lower case, the claim that
// answers, a claim that does not), after a policy question and after the warranty claim. The
// expected verdict comes from the rules below, not from a hand-written list of cases:
// - a "?" or "？" anywhere between two words makes the sentence before it a question, and ends it;
// - "!" ends the sentence wherever it stands; "." or "…" ends it only with a space after it before
//   the next word (so "TP.HCM", "1.5", "bền…rẻ" stay one sentence); the end of a post ends it;
// - a policy question passes only when the next sentence is the warranty claim stated whole;
// - a claim is stated only as a whole sentence that is no question.
// Then: a block (paragraph, list item, table cell) that ends with no end mark continues its sentence
// in the next block, so a policy phrase cut by a block edge reads as the uncut sentence; and the
// repo's published posts still pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import * as fab from './helpers/fabricated-content.mjs';
import { parsePost } from './helpers/blog-fixtures.mjs';
import { renderMarkdown } from './helpers/render-markdown.mjs';
import { blogPostSchema } from '../src/lib/blog/schema.ts';
import { selectPublishedPosts } from '../src/lib/blog/select-posts.ts';
import { checkPublishedPost } from '../src/lib/blog/content-gate.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { parseSnapshot } from '../src/lib/catalog/snapshot.ts';

const MODELS = groupCatalog(parseSnapshot(readFileSync(new URL('../src/data/catalog-snapshot.json', import.meta.url), 'utf8')).variations).models;
const FILE = 'src/content/blog/bai-kiem-thu-tach-cau.md';
const DATA = { title: 'Bài kiểm thử tách câu', description: 'Bài chỉ dùng trong kiểm thử cổng nội dung.', slug: 'bai-kiem-thu-tach-cau', intent: 'informational', sources: ['https://www.noithatminhphuc.com/'] };

/** Problem lines of the build's selection of one published post with `body`; empty when it is built. */
async function problems(body) {
  const entry = { id: DATA.slug, filePath: FILE, rendered: { html: await renderMarkdown(body) }, data: blogPostSchema.parse({ ...DATA, draft: false }) };
  try {
    selectPublishedPosts([entry], { models: MODELS, matcher: fab });
    return [];
  } catch (error) {
    return error.message.split('\n').slice(1).map((l) => l.trim());
  }
}
const verdict = async (body) => ((await problems(body)).length > 0 ? 'block' : 'pass');

const MARKS = ['.', '?', '!', '…', '...', '？'];
const QUESTION_MARKS = new Set(['?', '？']);
const SOFT_MARKS = new Set(['.', '…', '...']);
const SPACES = ['', ' '];
const ANSWER = 'Bảo hành 1 năm.';
const OTHER_CLAIM = 'Đổi mới trong 7 ngày.';
/** Followers: kind, text. */
const FOLLOWERS = [['end', ''], ['upper', 'Xem chi tiết.'], ['lower', 'xem chi tiết.'], ['answer', ANSWER], ['other-claim', OTHER_CLAIM]];
/** Leads: a policy question without its mark, and the warranty claim without its stop. */
const LEADS = [['question', 'Bảo hành bao lâu'], ['claim', 'Bảo hành 1 năm']];

/** Every punctuation run: one or two marks, a space or none before, between and after. */
function* punctuation() {
  for (const before of SPACES) for (const after of SPACES) {
    for (const m of MARKS) yield { marks: [m], text: `${before}${m}${after}`, spaced: [after === ' '] };
    for (const m1 of MARKS) for (const between of SPACES) for (const m2 of MARKS) {
      yield { marks: [m1, m2], text: `${before}${m1}${between}${m2}${after}`, spaced: [between === ' ' || after === ' ', after === ' '] };
    }
  }
}

/** The verdict the rules of the header give. */
function expected(lead, marks, spaced, follower) {
  const question = marks.some((m) => QUESTION_MARKS.has(m));
  const ends = follower === 'end' || question || marks.includes('!') || marks.some((m, i) => SOFT_MARKS.has(m) && spaced[i]);
  const followerStated = (follower === 'answer' || follower === 'other-claim') ? ends : true;
  if (lead === 'question') {
    if (question) return follower === 'answer' ? 'pass' : 'block';
    return followerStated ? 'pass' : 'block';
  }
  if (question) return 'block';
  return ends ? 'pass' : 'block';
}

const CASES = (() => {
  const seen = new Map();
  for (const [lead, leadText] of LEADS) for (const p of punctuation()) for (const [follower, text] of FOLLOWERS) {
    const body = `${leadText}${p.text}${text}`.trim();
    const want = expected(lead, p.marks, p.spaced, follower);
    const prior = seen.get(body);
    assert.ok(!prior || prior.want === want, `the rules give one verdict for ${JSON.stringify(body)}`);
    seen.set(body, { body, lead, follower, marks: p.marks.join(' '), want });
  }
  return [...seen.values()];
})();

test('sentence ends and questions: every end mark, alone or two in a row, every spacing, every follower', async () => {
  // Positive controls: the table holds every mark, both leads, every follower, and both verdicts.
  assert.ok(CASES.length > 1000);
  for (const m of MARKS) assert.ok(CASES.some((c) => c.marks.split(' ').includes(m)), m);
  for (const [f] of FOLLOWERS) for (const [l] of LEADS) assert.ok(CASES.some((c) => c.lead === l && c.follower === f), `${l} ${f}`);
  for (const [l] of LEADS) for (const want of ['pass', 'block']) assert.ok(CASES.some((c) => c.lead === l && c.want === want), `${l} ${want}`);
  const wrong = [];
  for (const c of CASES) {
    const got = await verdict(c.body);
    if (got !== c.want) wrong.push(`${JSON.stringify(c.body)}: ${got}, want ${c.want}`);
  }
  assert.deepEqual(wrong, [], `${wrong.length} of ${CASES.length}`);
});

test('the sentences of the PR #63 review: punctuation before or after a question mark', async () => {
  for (const [body, want] of [
    // N07: end punctuation before the "?", glued or spaced, still asks.
    ['Bảo hành bao lâu … ?', 'block'], ['Bảo hành bao lâu ... ?', 'block'], ['Bảo hành bao lâu …?', 'block'], ['Bảo hành bao lâu … ？', 'block'],
    ['Bảo hành bao lâu …？', 'block'], ['Bảo hành bao lâu ! ?', 'block'], ['Bảo hành bao lâu !?', 'block'],
    // The claim asked back after end punctuation is no stated claim.
    ['Bảo hành 1 năm … ?', 'block'], ['Bảo hành 1 năm ... ?', 'block'], ['Bảo hành 1 năm …?', 'block'], ['Bảo hành 1 năm … ？', 'block'],
    // B02: punctuation after the "?" neither hides the question nor the claim that answers it.
    ['Bảo hành bao lâu? …Xem chi tiết.', 'block'], ['Bảo hành bao lâu? !Xem chi tiết.', 'block'], ['Bảo hành bao lâu? …Bảo hành 1 năm.', 'pass'],
    // B01: a space before the "?", or the full-width one.
    ['Bảo hành bao lâu ?', 'block'], ['Bảo hành bao lâu？', 'block'], ['Bảo hành bao lâu ? Bảo hành 1 năm.', 'pass'],
  ]) assert.equal(await verdict(body), want, `${JSON.stringify(body)} → ${JSON.stringify(await problems(body))}`);
});

/** A list of services the shop does not offer, for the mechanism only (src/data/shop-policy.json has none). */
const NOT_OFFERED_FIXTURE = [{ id: 'giao-lap', phrases: ['giao lắp'] }];
const PRICES = [...new Set(MODELS.flatMap((m) => [m.priceFrom, ...m.options.map((o) => o.priceFrom)]))];
async function fixtureVerdict(body) {
  const issues = checkPublishedPost({ file: FILE, html: await renderMarkdown(body), frontmatter: [DATA.title, '', DATA.description] }, fab, { prices: PRICES, notOffered: NOT_OFFERED_FIXTURE });
  return issues.length > 0 ? 'block' : 'pass';
}

/** Block edges with no end mark before them a sentence goes on across: paragraphs, list items, a quote then a paragraph. */
const CUTS = [
  ['paragraphs', (a, b) => `${a}\n\n${b}`],
  ['list items', (a, b) => `- ${a}\n- ${b}`],
  ['quote, paragraph', (a, b) => `> ${a}\n\n${b}`],
];
/** Policy sentences with no claim stated in them, uncut: the gate's verdict on each is the reference. */
const CUT_SENTENCES = ['Đặt cọc 30% khi chốt đơn.', 'Được kiểm hàng.', 'Lỗi thì đổi mới.', 'Giao lắp tận quán.', 'Có giá sỉ.', 'Giá sỉ từ 10 ghế.', 'Bảo hành 2 năm.', 'Có COD toàn bộ đơn.', 'Đổi trả trong 7 ngày.', 'Shop có showroom ở Bình Dương.', 'Thanh toán khi nhận hàng nhé.'];

test('a phrase cut by a block edge with no end mark reads as the uncut sentence: every word boundary, every kind of block', async () => {
  const wrong = [];
  for (const sentence of CUT_SENTENCES) {
    const words = sentence.split(' ');
    const want = await verdict(sentence);
    const wantFixture = await fixtureVerdict(sentence);
    for (let k = 1; k < words.length; k++) {
      const [a, b] = [words.slice(0, k).join(' '), words.slice(k).join(' ')];
      for (const [kind, cut] of CUTS) {
        const body = cut(a, b);
        if (await verdict(body) !== want) wrong.push(`${kind} ${JSON.stringify(body)}: want ${want}`);
        if (await fixtureVerdict(body) !== wantFixture) wrong.push(`${kind} ${JSON.stringify(body)} (not-offered list): want ${wantFixture}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('the cut-block rows of the hole table cut by a paragraph or a list item read as their uncut sentences', async () => {
  for (const [body, uncut, want] of [
    ['Được kiểm\n\nhàng.', 'Được kiểm hàng.', 'block'],
    ['- Lỗi thì đổi\n- mới.', 'Lỗi thì đổi mới.', 'pass'],
    ['Giao\n\nlắp tận quán.', 'Giao lắp tận quán.', 'pass'],
    ['Có giá\n\nsỉ.', 'Có giá sỉ.', 'block'],
    ['- Giá\n- sỉ từ 10 ghế.', 'Giá sỉ từ 10 ghế.', 'block'],
    ['Bảo hành 1 năm.\n\nBảo\n\nhành 2 năm.', 'Bảo hành 1 năm. Bảo hành 2 năm.', 'block'],
  ]) {
    assert.equal(await verdict(uncut), want, `reference ${JSON.stringify(uncut)}`);
    assert.equal(await verdict(body), want, `${JSON.stringify(body)} → ${JSON.stringify(await problems(body))}`);
    assert.equal(await fixtureVerdict(body), await fixtureVerdict(uncut), `${JSON.stringify(body)} with the not-offered list`);
  }
});

test('no sentence goes on after an end mark, from or into a heading or a table cell; a claim may start or end at a block edge', async () => {
  for (const [body, want] of [
    ['Chọn vị trí đặt.\n\nCọc tre làm hàng rào.', 'pass'],
    ['Chọn vị trí đặt\n\nCọc tre làm hàng rào.', 'block'],
    ['## Chọn vị trí đặt\n\nCọc tre trang trí sân.', 'pass'],
    ['Chọn vị trí đặt\n\n## Cọc tre trang trí sân', 'pass'],
    ['| Vị trí đặt | Cọc trang trí |\n|---|---|\n| Góc | Tre |', 'pass'],
    ['## Bảo hành\n\nBảo hành 1 năm.', 'pass'],
    ['Chính sách bảo hành\n\nBảo hành 1 năm.', 'pass'],
    ['- Bảo hành 1 năm\n- Ghế bền.', 'pass'],
    ['| Chính sách | Bảo hành 1 năm |\n|---|---|', 'pass'],
    ['Bảo hành\n\n1 năm.', 'pass'],
    ['Bả\n\no hành.', 'pass'],
    ['Shop có show\n\nroom.', 'pass'],
  ]) assert.equal(await verdict(body), want, `${JSON.stringify(body)} → ${JSON.stringify(await problems(body))}`);
});

test('the repo\'s posts, published, pass the gate: no wrong block from the sentence split', async () => {
  const names = readdirSync('src/content/blog').filter((f) => f.endsWith('.md'));
  assert.ok(names.length >= 15, `positive control: ${names.length} posts`);
  const entries = await Promise.all(names.map(async (name) => {
    const { frontmatter, body } = parsePost(readFileSync(`src/content/blog/${name}`, 'utf8'));
    return { id: frontmatter.slug, filePath: `src/content/blog/${name}`, rendered: { html: await renderMarkdown(body) }, data: blogPostSchema.parse({ ...frontmatter, draft: false }) };
  }));
  let lines = [];
  try {
    selectPublishedPosts(entries, { models: MODELS, matcher: fab });
  } catch (error) {
    lines = error.message.split('\n').slice(1).map((l) => l.trim());
  }
  assert.deepEqual(lines, []);
});
