// Finds shop policy wording written outside src/data/shop-policy.json. Everything it looks for is
// derived from that file, never from a hand-written list of policy phrases:
// - each claim sentence (case, whitespace and the final "." do not matter);
// - each quantity in a claim ("1 năm", "7 ngày"), in digits or words ("một năm") and in its
//   equivalent unit ("12 tháng", "1 tuần");
// - each time range in a claim ("8h–20h"), in any notation: 8h, 8g, 8 giờ, 8:00, 08:00, 8h00,
//   8am / 8pm, 8 giờ sáng / chiều / tối, joined by –, -, —, ~, "đến", "tới", or written as two
//   nearby values such as `opens: '08:00', closes: '20:00'`.
// A lone time ("20:00 UTC" in a cron comment) is not a hit: only the claim's open-close pair is.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const POLICY_FILE = 'src/data/shop-policy.json';

/** NFC, lower case, every whitespace run (no-break and zero-width spaces included) as one space. */
export const normalize = (text) =>
  text.normalize('NFC').replace(/[\u00a0\u2000-\u200b\u202f\u2060\ufeff]/gu, ' ').replace(/\s+/gu, ' ').toLowerCase();

const NUMBER_WORDS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];
const UNITS = ['năm', 'tháng', 'tuần', 'ngày'];
const NOT_WORD_BEFORE = '(?<![\\p{L}\\p{N}])';
const NOT_WORD_AFTER = '(?![\\p{L}\\p{N}])';
const QUANTITY = new RegExp(`${NOT_WORD_BEFORE}(\\d+|${NUMBER_WORDS.join('|')})\\s*(${UNITS.join('|')})${NOT_WORD_AFTER}`, 'gu');
// A clock value: hour, then an optional unit (":mm", ".mm", or "h" / "g" glued to the hour, or
// "giờ", each with optional minutes) and an optional part of the day. The hour may not continue a
// number, a word, a decimal or a time. A spaced "8 h" is not a time: Tailwind writes "gap-8 h-20".
const TIME = /(?<![\p{L}\p{N}.:,])(\d{1,2})(?:(\s*:\s*|\.)(\d{2})|(\s*giờ\s*|h|g)(\d{2})?)?(?:\s*(am|pm|sáng|chiều|tối))?(?![\p{L}\p{N}])/gu;
const RANGE_JOIN = /^\s*(?:[-–—~]|->|đến|tới|to)\s*$/u;
const PAIR_MAX_GAP = 40;

const numberValue = (token) => (/^\d+$/u.test(token) ? Number(token) : NUMBER_WORDS.indexOf(token));

/** Clock values of `text` (normalized), with their place and whether a unit marks them as times. */
export function timeTokens(text) {
  return [...text.matchAll(TIME)].flatMap((m) => {
    let hour = Number(m[1]);
    const minute = Number(m[3] ?? m[5] ?? 0);
    const part = m[6];
    if (part === 'pm' || part === 'chiều' || part === 'tối') hour = hour < 12 ? hour + 12 : hour;
    if (part === 'am' && hour === 12) hour = 0;
    if (hour > 24 || minute > 59) return [];
    return [{ start: m.index, end: m.index + m[0].length, minutes: hour * 60 + minute, marked: Boolean(m[2] || m[4] || part) }];
  });
}

/** Open-close pairs of consecutive clock values: joined by a range sign, or both marked and close. */
export function timeRanges(text) {
  const tokens = timeTokens(text);
  const ranges = [];
  for (let i = 0; i + 1 < tokens.length; i++) {
    const [a, b] = [tokens[i], tokens[i + 1]];
    const gap = text.slice(a.end, b.start);
    const joined = RANGE_JOIN.test(gap) && (a.marked || b.marked);
    const near = a.marked && b.marked && gap.length <= PAIR_MAX_GAP;
    if (joined || near) ranges.push({ open: a.minutes, close: b.minutes, start: a.start, end: b.end });
  }
  return ranges;
}

/** Quantities of `text` (normalized): every written form of the same amount. */
export function quantities(text) {
  return [...text.matchAll(QUANTITY)].flatMap((m) => {
    const n = numberValue(m[1]);
    return n < 0 ? [] : [{ n, unit: m[2], start: m.index, end: m.index + m[0].length }];
  });
}

/** The same amount in each unit it converts to exactly. */
function equivalents({ n, unit }) {
  const out = [{ n, unit }];
  if (unit === 'năm') out.push({ n: n * 12, unit: 'tháng' });
  if (unit === 'tháng' && n % 12 === 0) out.push({ n: n / 12, unit: 'năm' });
  if (unit === 'tuần') out.push({ n: n * 7, unit: 'ngày' });
  if (unit === 'ngày' && n % 7 === 0) out.push({ n: n / 7, unit: 'tuần' });
  return out;
}

const sameAmount = (a, b) => equivalents(a).some((e) => e.n === b.n && e.unit === b.unit);

/**
 * What to look for, per claim of the policy data: its sentence, its quantities and its time ranges.
 * `leftoverDigits` lists digits of the claim no quantity or range accounts for, so a claim worded in
 * a way this file cannot read is reported instead of silently checked by its sentence only.
 */
export function policyNeedles(policy) {
  return Object.entries(policy.claims).map(([id, claim]) => {
    const text = normalize(claim.text);
    const qs = quantities(text);
    const rs = timeRanges(text);
    let rest = text;
    for (const span of [...qs, ...rs].sort((x, y) => y.start - x.start)) rest = rest.slice(0, span.start) + rest.slice(span.end);
    return {
      id,
      sentence: text.replace(/\.$/u, ''),
      quantities: qs.map(({ n, unit }) => ({ n, unit })),
      ranges: rs.map(({ open, close }) => ({ open, close })),
      leftoverDigits: rest.match(/\d+/gu) ?? [],
    };
  });
}

/** Every policy wording of `files` ([{ path, text }]) outside the policy file: [{ path, claim, kind, found }]. */
export function findHardcodedPolicy(files, policy) {
  const needles = policyNeedles(policy);
  const hits = [];
  for (const file of files) {
    if (file.path === POLICY_FILE) continue;
    const text = normalize(file.text);
    const qs = quantities(text);
    const rs = timeRanges(text);
    for (const needle of needles) {
      if (text.includes(needle.sentence)) hits.push({ path: file.path, claim: needle.id, kind: 'sentence', found: needle.sentence });
      for (const q of qs) {
        if (needle.quantities.some((want) => sameAmount(want, q))) hits.push({ path: file.path, claim: needle.id, kind: 'quantity', found: text.slice(q.start, q.end) });
      }
      for (const r of rs) {
        if (needle.ranges.some((want) => want.open === r.open && want.close === r.close)) hits.push({ path: file.path, claim: needle.id, kind: 'hours', found: text.slice(r.start, r.end) });
      }
    }
  }
  return hits;
}

const TEXT_FILE = /\.(?:astro|[cm]?[jt]sx?|json|md|mdx|html|css|svg|txt|ya?ml)$/u;

/** Every text file under `dir` of `repo` (repo-relative POSIX paths), read as UTF-8. */
export function readTextTree(repo, dir = 'src') {
  const out = [];
  const walk = (rel) => {
    for (const entry of readdirSync(path.join(repo, rel), { withFileTypes: true })) {
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.isFile() && TEXT_FILE.test(entry.name)) out.push({ path: child, text: readFileSync(path.join(repo, child), 'utf8') });
    }
  };
  walk(dir);
  return out;
}

export const readPolicy = (repo) => JSON.parse(readFileSync(path.join(repo, POLICY_FILE), 'utf8'));
