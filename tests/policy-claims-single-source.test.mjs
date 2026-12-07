// src/data/shop-policy.json is the only place a shop policy sentence or the shop's hours are
// written; pages, components and config read them through claimText() / policyPage()
// (src/lib/shop-policy/shop-policy.ts). This test scans every text file under src/ for wording
// derived from that JSON itself (tests/helpers/policy-claim-needles.mjs): each claim sentence, each
// quantity of a claim and each time range of a claim, in any notation. No phrase list is written
// here, so a claim added to the JSON is guarded with no change to this file.
// Blog posts (src/content/blog/) are prose, not a second source: a post may write "sau 1 năm sử
// dụng" or "lau ghế 7 ngày một lần", and where it speaks for the shop the content gate
// (src/lib/blog/content-gate.ts) compares its policy values with the JSON at build time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { POLICY_FILE, findHardcodedPolicy, normalize, policyNeedles, readPolicy, readTextTree } from './helpers/policy-claim-needles.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const policy = readPolicy(REPO);
const needles = policyNeedles(policy);
const BLOG_POSTS = 'src/content/blog/';
const tree = readTextTree(REPO, 'src').filter((f) => !f.path.startsWith(BLOG_POSTS));

const format = (hits) => hits.map((h) => `${h.path}: ${h.kind} "${h.found}" duplicates claim ${h.claim}`).join('\n');

const INJECT_INTO = 'src/components/layout/Footer.astro';

/**
 * Hits in a copy of the real source tree where `snippet` is appended to one real file (in memory,
 * nothing is written), counted in that file only, so hits elsewhere in the tree cannot satisfy it.
 */
function injectedHits(snippet) {
  const file = tree.find((f) => f.path === INJECT_INTO);
  assert.ok(file, `${INJECT_INTO} is in the scanned tree`);
  assert.deepEqual(findHardcodedPolicy([file], policy), [], `positive control: ${INJECT_INTO} holds no policy wording before the paste`);
  const copy = tree.map((f) => (f === file ? { ...f, text: `${f.text}\n${snippet}\n` } : f));
  return findHardcodedPolicy(copy, policy).filter((h) => h.path === INJECT_INTO);
}

const hhmm = (minutes, pad) => `${String(Math.floor(minutes / 60)).padStart(pad ? 2 : 1, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const hour = (minutes) => Math.floor(minutes / 60);
const NUMBER_WORDS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];

/** Ways to write an open-close range, built from the range itself. */
function rangeForms({ open, close }) {
  const [o, c] = [hour(open), hour(close)];
  const forms = [
    `${hhmm(open)} – ${hhmm(close)}`,
    `${hhmm(open, true)}-${hhmm(close, true)}`,
    `${o}h–${c}h`,
    `${o}h00 - ${c}h00`,
    `${o}g-${c}g`,
    `${o}-${c}h`,
    `từ ${o} giờ đến ${c} giờ`,
    `${o}h tới ${c}h`,
    `${hhmm(open).replace(':', '.')} - ${hhmm(close).replace(':', '.')}`,
    `{ opens: '${hhmm(open, true)}', closes: '${hhmm(close, true)}' }`,
    `<span>Mở cửa ${o}H</span> <span>đến ${c}H</span>`,
  ];
  if (o < 12 && c > 12) forms.push(`${o}am – ${c - 12}pm`, `${o} giờ sáng - ${c - 12} giờ tối`);
  return forms;
}

/** Ways to write a quantity, built from the quantity itself. */
function quantityForms({ n, unit }) {
  const forms = [`${n} ${unit}`, `${n}${unit}`, `${n}\u00a0${unit.toUpperCase()}`];
  if (n < NUMBER_WORDS.length) forms.push(`${NUMBER_WORDS[n]} ${unit}`);
  if (unit === 'năm') forms.push(`${n * 12} tháng`);
  if (unit === 'ngày' && n % 7 === 0) forms.push(`${n / 7} tuần`);
  return forms;
}

test(`no policy sentence or shop hours are written outside ${POLICY_FILE}`, () => {
  assert.ok(tree.length > 50, `positive control: the scan reads the source tree (${tree.length} files)`);
  const hits = findHardcodedPolicy(tree, policy);
  assert.deepEqual(hits, [], `policy wording outside ${POLICY_FILE}; read it with claimText()/policyPage() instead:\n${format(hits)}`);
});

test('every number of every claim is read as a quantity or a time range, so it is guarded in every notation', () => {
  for (const n of needles) assert.deepEqual(n.leftoverDigits, [], `claim ${n.id}: digits the scan cannot read`);
  assert.ok(needles.some((n) => n.ranges.length > 0), 'positive control: some claim holds a time range');
  assert.ok(needles.some((n) => n.quantities.length > 0), 'positive control: some claim holds a quantity');
});

test('a claim sentence pasted into a copy of the source tree is caught, in any case and spacing', () => {
  for (const n of needles) {
    const text = policy.claims[n.id].text;
    for (const pasted of [text, `<p>${text.toUpperCase()}</p>`, `'${text.replace(/ /gu, '\n    ').replace(/\.$/u, '')}'`]) {
      const hits = injectedHits(pasted);
      assert.ok(hits.some((h) => h.claim === n.id && h.kind === 'sentence'), `${JSON.stringify(pasted)} is not caught as claim ${n.id}`);
    }
  }
});

test('a claim\'s hours pasted into a copy of the source tree are caught in every notation', () => {
  for (const n of needles) {
    for (const range of n.ranges) {
      for (const form of rangeForms(range)) {
        const hits = injectedHits(form);
        assert.ok(hits.some((h) => h.claim === n.id && h.kind === 'hours'), `${JSON.stringify(form)} is not caught as claim ${n.id}`);
      }
    }
  }
});

test('a claim\'s quantity pasted into a copy of the source tree is caught in every notation', () => {
  for (const n of needles) {
    for (const q of n.quantities) {
      for (const form of quantityForms(q)) {
        const hits = injectedHits(`const shown = '${form}';`);
        assert.ok(hits.some((h) => h.claim === n.id && h.kind === 'quantity'), `${JSON.stringify(form)} is not caught as claim ${n.id}`);
      }
    }
  }
});

test('other times and amounts are not mistaken for a claim', () => {
  const ranges = needles.flatMap((n) => n.ranges);
  const quantities = needles.flatMap((n) => n.quantities);
  const other = [
    ...ranges.flatMap(({ open, close }) => [`${hour(open) + 1}h–${hour(close)}h`, `${hour(open)}h–${hour(close) + 2}h`, `${hour(close)}h–${hour(open)}h`]),
    ...ranges.map(({ open, close }) => `<div class="gap-${hour(open)} h-${hour(close)}"></div>`),
    ...ranges.map(({ close }) => `// cron at ${hhmm(close, true)} UTC`),
    ...quantities.map(({ n, unit }) => `${n + 1} ${unit}`),
  ];
  const hits = injectedHits(other.join('\n'));
  assert.deepEqual(hits, [], format(hits));
});

test('the policy file itself is not scanned, and normalizing keeps Vietnamese letters', () => {
  assert.ok(tree.some((f) => f.path === POLICY_FILE), 'positive control: the policy file is in the tree');
  assert.deepEqual(findHardcodedPolicy(tree.filter((f) => f.path === POLICY_FILE), policy), []);
  assert.equal(normalize('Nhận\u00a0BÁO\n  giá'), 'nhận báo giá');
});
