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
// Then the premise of the gate: a block (paragraph, list item, quote, heading, table cell, in
// Markdown or HTML) is a hard sentence boundary, nothing joins two blocks. Generated: a block that is
// a whole claim without its full stop, in every kind of block, before and after every kind of other
// block (a price sentence, another claim, a policy question and its answer), passes; a block's
// verdict does not depend on its neighbour's; and the repo's published posts still pass.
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

const PRICES = [...new Set(MODELS.flatMap((m) => [m.priceFrom, ...m.options.map((o) => o.priceFrom)]))];
const POLICY = JSON.parse(readFileSync(new URL('../src/data/shop-policy.json', import.meta.url), 'utf8'));

/** Policy-rule issues of the gate on `body` (no fabricated-phrase rule, which reads across blocks by design). */
async function policyRules(body) {
  const issues = checkPublishedPost({ file: FILE, html: await renderMarkdown(body), frontmatter: [DATA.title, '', DATA.description] }, fab, { prices: PRICES });
  return issues.filter((i) => i.rule.startsWith('policy')).map((i) => i.rule);
}

/** Kinds of block: how `parts` (one per block) are written, each part its own block. */
const numbered = (parts) => parts.map((part, i) => `${i + 1}. ${part}`).join('\n');
const markdownTable = (parts) => `| ${parts.join(' | ')} |\n|${parts.map(() => '---').join('|')}|\n| ${parts.map(() => 'x').join(' | ')} |`;
const htmlCells = (tag, inner) => (parts) => `<table><tr>${parts.map((part) => `<${tag}>${inner(part)}</${tag}>`).join('')}</tr></table>`;
const BLOCK_KINDS = [
  ['paragraphs', (parts) => parts.join('\n\n')],
  ['list items', (parts) => parts.map((part) => `- ${part}`).join('\n')],
  ['numbered items', numbered],
  ['quotes', (parts) => parts.map((part) => `> ${part}`).join('\n\n')],
  ['headings', (parts) => parts.map((part) => `## ${part}`).join('\n\n')],
  ['markdown cells', markdownTable],
  ['html td', htmlCells('td', (t) => t)],
  ['html td p', htmlCells('td', (t) => `<p>${t}</p>`)],
  ['html th p', htmlCells('th', (t) => `<p>${t}</p>`)],
];

/** Every claim of src/data/shop-policy.json as a block with no full stop: a whole claim. */
const CLAIMS_NO_STOP = Object.values(POLICY.claims).map((c) => c.text.replace(/\.$/u, ''));
const PRICE_SENTENCE = `Ghế CNC giá từ ${PRICES[0].toLocaleString('vi-VN')} đồng.`;
const QUESTION = 'Bảo hành bao lâu?';
/** Other blocks that, alone or after a claim, are valid: [label, parts]. */
const NEIGHBOURS = [
  ['price sentence', [PRICE_SENTENCE]],
  ['other claim', [OTHER_CLAIM]],
  ['plain sentence', ['Xem chi tiết.']],
  ['question and its answer', [QUESTION, ANSWER]],
];

test('B04, B05: a block that is a whole claim with no full stop is a claim in every kind of block, before or after every other block', async () => {
  assert.ok(CLAIMS_NO_STOP.length >= 10, 'positive control: the data has its claims');
  assert.equal(await verdict(PRICE_SENTENCE), 'pass', 'positive control: the price sentence is a catalog price');
  const wrong = [];
  for (const claim of CLAIMS_NO_STOP) {
    assert.equal(await verdict(claim), 'pass', `positive control: ${JSON.stringify(claim)} alone`);
    for (const [kind, write] of BLOCK_KINDS) {
      for (const [label, parts] of NEIGHBOURS) {
        for (const [where, sequence] of [['before', [claim, ...parts]], ['after', [...parts, claim]], ['between', [parts[0], claim, ...parts.slice(1)]]]) {
          // "between" splits a question from its answer: the claim stands between them, so it is a question without an answer.
          if (where === 'between' && parts.length > 1) continue;
          const body = write(sequence);
          if (await verdict(body) !== 'pass') wrong.push(`${kind} ${label} ${where} ${JSON.stringify(claim)}: ${JSON.stringify(body)}`);
        }
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('B04: the claim without its full stop, then a price sentence, as list items or paragraphs', async () => {
  for (const body of [
    `- Giao hàng toàn quốc\n- Hàng lắp sẵn\n- Ghế CNC giá từ 130.000 đồng.`,
    `Giao hàng toàn quốc\n\nHàng lắp sẵn\n\nGhế CNC giá từ 130.000 đồng.`,
    `1. Giao hàng toàn quốc\n2. Hàng lắp sẵn\n3. Ghế CNC giá từ 130.000 đồng.`,
  ]) assert.equal(await verdict(body), 'pass', JSON.stringify(body));
});

test('B05: the claim without its full stop, then a policy question and its answer, as paragraphs or list items', async () => {
  for (const body of [
    'Giao hàng toàn quốc\n\nBảo hành bao lâu?\n\nBảo hành 1 năm.',
    '- Giao hàng toàn quốc\n- Bảo hành bao lâu?\n- Bảo hành 1 năm.',
    '1. Giao hàng toàn quốc\n2. Bảo hành bao lâu?\n3. Bảo hành 1 năm.',
  ]) assert.equal(await verdict(body), 'pass', JSON.stringify(body));
  // The question is still answered only by the next block, a stated claim on its topic.
  for (const answer of [OTHER_CLAIM, 'Xem chi tiết.', PRICE_SENTENCE]) {
    for (const [kind, write] of BLOCK_KINDS) {
      assert.equal(await verdict(write(['Giao hàng toàn quốc', QUESTION, answer])), 'block', `${kind}: ${answer}`);
    }
  }
});

/** Pieces of blocks: policy words cut anywhere, claims with no stop, valid sentences; none is a question. */
const PIECES = [
  ...['Đặt cọc 30% khi chốt đơn.', 'Được kiểm hàng.', 'Lỗi thì đổi mới.', 'Giao lắp tận quán.', 'Có giá sỉ.', 'Giá sỉ từ 10 ghế.', 'Bảo hành 2 năm.', 'Đổi trả trong 7 ngày.', 'Bảo hành 1 năm.']
    .flatMap((sentence) => { const w = sentence.split(' '); return w.slice(1).flatMap((_, i) => [w.slice(0, i + 1).join(' '), w.slice(i + 1).join(' ')]); }),
  ...CLAIMS_NO_STOP, PRICE_SENTENCE, OTHER_CLAIM, 'Xem chi tiết.', 'Không', 'Chọn vị trí đặt', 'Cọc tre trang trí sân.',
].filter((piece, i, all) => all.indexOf(piece) === i);

test('a block is a hard sentence boundary: the policy rules on two blocks are the rules on each alone, in every kind of block', async () => {
  const alone = new Map();
  for (const piece of PIECES) alone.set(piece, (await policyRules(piece)).length > 0);
  assert.ok([...alone.values()].some(Boolean) && [...alone.values()].some((b) => !b), 'positive control: some pieces are blocked, some are not');
  const wrong = [];
  for (const a of PIECES) for (const b of PIECES) {
    const want = alone.get(a) || alone.get(b);
    for (const [kind, write] of BLOCK_KINDS.slice(0, 4)) {
      const got = (await policyRules(write([a, b]))).length > 0;
      if (got !== want) wrong.push(`${kind} ${JSON.stringify([a, b])}: ${got ? 'block' : 'pass'}, want ${want ? 'block' : 'pass'}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('no sentence goes on from one block into the next: a block with no end mark, then a block that would complete it', async () => {
  for (const [body, want] of [
    ['Chọn vị trí đặt\n\nCọc tre làm hàng rào.', 'pass'],
    ['- Giao\n- lắp tận quán.', 'pass'],
    ['Bảo hành 1 năm\n\nGhế bền.', 'pass'],
    ['Bảo hành\n\n1 năm.', 'pass'],
    ['| Vị trí đặt | Cọc trang trí |\n|---|---|\n| Góc | Tre |', 'pass'],
    ['<ul><li><p>Bảo hành 2</p></li><li><p>năm.</p></li></ul>', 'pass'],
    ['<blockquote><p>Có giá</p></blockquote><p>sỉ.</p>', 'pass'],
  ]) assert.equal(await verdict(body), want, `${JSON.stringify(body)} → ${JSON.stringify(await problems(body))}`);
});

/** Verdict of `body` as the build's gate gives it on the uncut or reference form, then on each variant: every variant must equal it. */
async function assertSameAs(reference, variants, label) {
  const want = await verdict(reference);
  const wrong = [];
  for (const body of variants) {
    const got = await verdict(body);
    if (got !== want) wrong.push(`${label} ${JSON.stringify(body)}: ${got}, want ${want} (as ${JSON.stringify(reference)})`);
  }
  assert.deepEqual(wrong, []);
  return want;
}

/** Control characters a writer could type or paste: every C0 one but the whitespace the Markdown renderer reads as a line break or tab. */
const CONTROLS = Array.from({ length: 31 }, (_, i) => String.fromCharCode(i + 1)).filter((c) => !'\t\n\r'.includes(c));

test('B02: a raw control character in the content is no block edge: it reads as the space it stands for, whatever character it is', async () => {
  for (const [label, reference, make] of [
    ['negation of the claim', 'Không Bảo hành 1 năm.', (c) => `Không${c}Bảo hành 1 năm.`],
    ['claim words', 'Bảo hành 1 năm.', (c) => `Bảo${c}hành 1 năm.`],
    ['question then claim', 'Bảo hành bao lâu? Bảo hành 1 năm.', (c) => `Bảo hành bao lâu?${c}Bảo hành 1 năm.`],
    ['question words', 'Bảo hành bao lâu?', (c) => `Bảo${c}hành bao lâu?`],
    ['claim then claim', 'Bảo hành 1 năm. Bảo hành 2 năm.', (c) => `Bảo hành 1 năm.${c}Bảo hành 2 năm.`],
  ]) {
    await assertSameAs(reference, CONTROLS.map(make), label);
  }
  assert.equal(await verdict('Không Bảo hành 1 năm.'), 'block', 'positive control: the negated claim is blocked');
  assert.equal(await verdict('Không\u001eBảo hành 1 năm.'), 'block');
  assert.equal(await verdict('Không\u001e\u001eBảo hành 1 năm.'), 'block');
  assert.equal(await verdict('Chọn vị trí đặt\u001eCọc tre trang trí sân.'), await verdict('Chọn vị trí đặt Cọc tre trang trí sân.'));
});

test('B03: a table cell never joins its neighbour, as raw HTML (td or th, with a paragraph or markup inside) or as Markdown', async () => {
  const cell = (tag, inner) => (text) => `<${tag}>${inner(text)}</${tag}>`;
  const inners = [['bare', (t) => t], ['p', (t) => `<p>${t}</p>`], ['strong', (t) => `<strong>${t}</strong>`], ['p+strong', (t) => `<p><strong>${t}</strong></p>`]];
  const html = (a, b, tag, inner) => `<table><tr>${cell(tag, inner)(a)}${cell(tag, inner)(b)}</tr></table>`;
  // Pairs of cells whose words, read as one sentence, would be a policy phrase or a claim mention; the Markdown table is the reference.
  for (const [a, b] of [['Vị trí đặt', 'Cọc trang trí'], ['Đặt', 'cọc'], ['Giá', 'sỉ'], ['Được kiểm', 'hàng'], ['Bảo hành', '1 năm'], ['Bảo hành 2', 'năm'], ['Chọn vị trí đặt', 'Cọc tre trang trí sân']]) {
    const variants = [];
    for (const tag of ['td', 'th']) for (const [, inner] of inners) variants.push(html(a, b, tag, inner));
    await assertSameAs(`| ${a} | ${b} |\n|---|---|\n| x | y |`, variants, 'html cells');
  }
  assert.equal(await verdict(html('Vị trí đặt', 'Cọc trang trí', 'td', inners[1][1])), 'pass');
  assert.equal(await verdict(html('Vị trí đặt', 'Cọc trang trí', 'th', inners[1][1])), 'pass');
  // A paragraph then a cell, or a cell then a paragraph: blocks never join, so the cell stands alone.
  assert.equal(await verdict(`Vị trí đặt\n\n${html('Cọc trang trí', 'x', 'td', inners[1][1])}`), await verdict('| Cọc trang trí | x |\n|---|---|\n| y | z |'));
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
