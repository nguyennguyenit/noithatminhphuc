// Properties of src/lib/shop-policy/shop-policy.ts, the only source of the shop's policy claims, and
// of the article check behind tests/dist/policy-pages.test.mjs.
//
// The four ways a wrong policy sentence used to reach the site are negative tests here (`examples`
// replay each on the real data first):
// - Ma: a page lists a claim id that does not exist          -> parse throws, naming pages.<topic>.claims.<i>
// - Mb: a claim without its confirmation (confirmedAt)       -> parse throws, naming claims.<id>.confirmedAt
// - Mc: a component calls claimText() with a mistyped id     -> type error TS2345 (astro check)
// - Md: the template adds a hand-written <li> to the article -> the article check reports it
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import raw from '../../src/data/shop-policy.json' with { type: 'json' };
import { CONFIRMED_BY, POLICY_DESCRIPTION_MAX, buildPolicyPage, parseShopPolicy } from '../../src/lib/shop-policy/shop-policy.ts';
import { policyArticleReport } from '../helpers/policy-article.mjs';
import { propertyOptions } from '../helpers/fast-check-options.mjs';

const clone = (v) => structuredClone(v);

// ---- generated valid policy data -------------------------------------------------------------
const arbId = fc.stringMatching(/^[a-z][A-Za-z0-9]{0,11}$/);
const arbTopic = fc.stringMatching(/^[a-z][a-z-]{0,10}$/);
const arbSentence = fc.tuple(fc.constantFrom('B', 'Đ', 'H', 'K', 'T', '1', '(', 'Ư'), fc.string({ maxLength: 40, unit: 'grapheme' }))
  .map(([first, rest]) => `${first}${rest.replace(/[\r\n\u2028\u2029]/g, ' ')}.`);
const arbDate = fc.date({ min: new Date('2000-01-01T00:00:00Z'), max: new Date('2099-12-31T00:00:00Z'), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));
const arbClaim = fc.record({ text: arbSentence, confirmedAt: arbDate, confirmedBy: fc.constant(CONFIRMED_BY) });
const arbPolicy = fc.uniqueArray(arbId, { minLength: 1, maxLength: 8 }).chain((ids) => fc.record({
  claims: fc.tuple(...ids.map(() => arbClaim)).map((cs) => Object.fromEntries(ids.map((id, i) => [id, cs[i]]))),
  pages: fc.uniqueArray(arbTopic, { minLength: 1, maxLength: 4 }).chain((topics) => fc.tuple(...topics.map(() => fc.record({
    title: arbSentence.map((t) => t.slice(0, -1).trimEnd() || 'T'),
    claims: fc.shuffledSubarray(ids, { minLength: 1 }),
  }))).map((pages) => Object.fromEntries(topics.map((t, i) => [t, pages[i]])))),
}));

const parseError = (data) => {
  try {
    parseShopPolicy(data);
  } catch (err) {
    return err.message;
  }
  return null;
};

// The meta description: the title, then the first k claims whole and in page order, k >= 1; past
// the first claim it stays within the suggested length, and the next claim would not fit.
const assertPolicyDescription = (description, title, texts) => {
  const head = `${title} của Nội Thất Minh Phúc:`;
  const withClaims = (k) => [head, ...texts.slice(0, k)].join(' ');
  const k = texts.findLastIndex((_, i) => withClaims(i + 1) === description) + 1;
  assert.ok(k >= 1, `description is the title and the first claims, whole: ${JSON.stringify(description)}`);
  if (k > 1) assert.ok(description.length <= POLICY_DESCRIPTION_MAX, description);
  if (k < texts.length) assert.ok(withClaims(k + 1).length > POLICY_DESCRIPTION_MAX, `claim ${k + 1} fits but is left out`);
};

test('every valid policy parses, and policyPage is total and keeps each page\'s claim order', (t) => {
  fc.assert(fc.property(arbPolicy, (data) => {
    const policy = parseShopPolicy(clone(data));
    for (const [topic, p] of Object.entries(data.pages)) {
      const model = buildPolicyPage(policy, topic);
      assert.equal(model.title, p.title);
      assert.deepEqual(model.items.map((i) => i.id), p.claims);
      assert.deepEqual(model.items.map((i) => i.text), p.claims.map((id) => data.claims[id].text));
      assertPolicyDescription(model.description, p.title, model.items.map((i) => i.text));
    }
  }), propertyOptions(t, { examples: [[clone(raw)]] }));
});

test('Ma: a page listing a claim id that does not exist is rejected, naming the field', (t) => {
  const arbCase = arbPolicy.chain((data) => fc.record({
    data: fc.constant(data),
    topic: fc.constantFrom(...Object.keys(data.pages)),
    bad: arbId.filter((id) => !Object.hasOwn(data.claims, id)),
  }).chain((c) => fc.record({ ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, fc.constant(v)])), index: fc.nat({ max: c.data.pages[c.topic].claims.length - 1 }) })));
  const ma = { data: clone(raw), topic: 'bao-hanh', bad: 'warrantyy', index: 0 };
  fc.assert(fc.property(arbCase, ({ data, topic, bad, index }) => {
    const mutated = clone(data);
    mutated.pages[topic].claims[index] = bad;
    assert.match(parseError(mutated) ?? 'accepted', new RegExp(`pages\\.${topic}\\.claims\\.${index}: unknown claim id "${bad}"`));
  }), propertyOptions(t, { examples: [[ma]] }));
});

// A claim mutation, and the error line it must produce: `claims.<id><suffix>`.
const CLAIM_MUTATIONS = {
  'missing confirmedAt': [(c) => { delete c.confirmedAt; }, '.confirmedAt: Required'],
  'missing confirmedBy': [(c) => { delete c.confirmedBy; }, '.confirmedBy: Invalid literal value'],
  'missing text': [(c) => { delete c.text; }, '.text: Required'],
  'confirmedBy someone else': [(c) => { c.confirmedBy = 'owner'; }, '.confirmedBy: Invalid literal value'],
  'confirmedAt not a date': [(c) => { c.confirmedAt = '03/12/2026'; }, '.confirmedAt: Invalid date'],
  'text without the final period': [(c) => { c.text = c.text.replace(/\.+$/u, ''); }, '.text: one sentence ending with "."'],
  'text on two lines': [(c) => { c.text = `${c.text}\nThêm dòng.`; }, '.text: one sentence ending with "."'],
  'an extra field (source)': [(c) => { c.source = 'https://example.invalid/chat'; }, ': Unrecognized key(s) in object: \'source\''],
};

test('Mb: a claim without its confirmation, or with any other bad field, is rejected, naming the field', (t) => {
  const arbCase = arbPolicy.chain((data) => fc.record({
    data: fc.constant(data),
    id: fc.constantFrom(...Object.keys(data.claims)),
    mutation: fc.constantFrom(...Object.keys(CLAIM_MUTATIONS)),
  }));
  const mb = { data: clone(raw), id: 'warranty', mutation: 'missing confirmedAt' };
  fc.assert(fc.property(arbCase, ({ data, id, mutation }) => {
    const [apply, suffix] = CLAIM_MUTATIONS[mutation];
    const mutated = clone(data);
    apply(mutated.claims[id]);
    const err = parseError(mutated) ?? 'accepted';
    const field = `claims.${id}${suffix}`;
    assert.ok(err.includes(field), `${mutation}: want ${JSON.stringify(field)} in ${JSON.stringify(err)}`);
  }), propertyOptions(t, { examples: [[mb]] }));
});

test('Mc: claimText() with a mistyped id is a type error; the right id compiles', () => {
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
  const module = fileURLToPath(new URL('../../src/lib/shop-policy/shop-policy.ts', import.meta.url));
  const dir = mkdtempSync(path.join(tmpdir(), 'shop-policy-mc-'));
  const compile = (id) => {
    const file = path.join(dir, `use-${id}.ts`);
    writeFileSync(file, `import { claimText } from ${JSON.stringify(module)};\nexport const shown: string = claimText(${JSON.stringify(id)});\n`);
    try {
      execFileSync(process.execPath, [tsc, '--noEmit', '--strict', '--skipLibCheck', '--target', 'es2022', '--module', 'esnext', '--moduleResolution', 'bundler',
        '--resolveJsonModule', '--allowImportingTsExtensions', file], { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
      return { status: 0, out: '' };
    } catch (err) {
      return { status: err.status, out: `${err.stdout}${err.stderr}` };
    }
  };
  try {
    assert.deepEqual(compile('warranty'), { status: 0, out: '' }, 'positive control: a real claim id compiles');
    const typo = compile('warrantyy');
    assert.notEqual(typo.status, 0);
    assert.match(typo.out, /error TS2345: Argument of type '"warrantyy"' is not assignable/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The template's markup (src/pages/chinh-sach-[topic].astro), rendered from a page model.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const renderArticle = (model, { extraLi = [], extraP = [] } = {}) => `<!doctype html><html><body><main>
  <article data-policy="${model.topic}"><h1>${esc(model.title)}</h1>
  <ul>${model.items.map((i) => `<li data-claim="${i.id}">${esc(i.text)}</li>`).join('')}${extraLi.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
  ${extraP.map((s) => `<p>${esc(s)}</p>`).join('')}</article></main></body></html>`;

test('Md: the article check passes a page rendered from its data and reports any sentence added to it', (t) => {
  const arbCase = arbPolicy.chain((data) => fc.record({
    data: fc.constant(data),
    topic: fc.constantFrom(...Object.keys(data.pages)),
    added: arbSentence,
    as: fc.constantFrom('extraLi', 'extraP'),
  }));
  const md = { data: clone(raw), topic: 'giao-hang', added: 'Miễn phí giao hàng toàn quốc.', as: 'extraLi' };
  fc.assert(fc.property(arbCase, ({ data, topic, added, as }) => {
    const model = buildPolicyPage(parseShopPolicy(clone(data)), topic);
    assert.deepEqual(policyArticleReport(renderArticle(model), model).problems, []);
    const report = policyArticleReport(renderArticle(model, { [as]: [added] }), model);
    assert.notDeepEqual(report.problems, [], `${as} ${JSON.stringify(added)} not reported`);
    if (as === 'extraLi' && !model.items.some((i) => i.text === added.trim())) assert.ok(report.extra.includes(added.normalize('NFC').replace(/\s+/g, ' ').trim()));
  }), propertyOptions(t, { examples: [[md]] }));
});
