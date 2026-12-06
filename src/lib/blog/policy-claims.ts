// Policy and price claims of a blog post, compared with the shop's confirmed claims
// (src/data/shop-policy.json, read through confirmedClaimTexts()). Pure: the caller passes the claim
// sentences, so tests can use the real data or their own. Nothing here names a policy topic: every
// word looked for comes from the claim sentences, so a claim added to the JSON is guarded with no
// change to this file.
//
// Text is read as tokens: words (runs of letters and digits, compared lower case) and values read by
// src/lib/shop-policy/claim-values.ts (a quantity "N năm/tháng/tuần/ngày", a clock time or an
// open-close range in any notation). Two values are equal when they are the same amount or the same
// hours, so a claim may be written with its value in another notation and still be the claim.
//
// 1. Stated claims pass. A claim's tokens found in a block (paragraph, list item, heading, table
//    cell, frontmatter string) starting at the block's start or right after a sentence end
//    (". ! ? …" then a space) and ending at the block's end or right before the next sentence are
//    the claim as the data states it (a claim is one sentence, the schema says), and are left out
//    whole. Anything glued to it in the same sentence ("Không " before, ", 2 năm cho nệm" after,
//    "Lưu ý: " before) keeps it a mention of the claim, not the claim.
// 2. Mentions, derived from each claim sentence, looked for in what is left, never across a
//    sentence end or a block:
//    - every run of three consecutive words of the claim;
//    - for a claim without a value: the last two words of each part of it set off by a comma, and
//      each word in its brackets (an alias the claim gives itself);
//    - for a claim with a value: the run of words written right before or after the value, with a
//      value of the same kind (quantity, clock) in the same block, no more tokens away than the
//      claim is long. The words alone ("để được tư vấn") are not a claim; the words with a value
//      are, whatever the value.
//    A mention is reported with the claim it touches; the post passes only by stating the claim.
// Known leftovers: a policy topic the claims share none of these word runs with (a synonym, a lone
// word such as "showroom" without the words the claim puts before it, a topic the data has no claim
// for) passes; so does a mention cut between two blocks.
import { normalize, quantities, sameAmount, timeRanges, timeTokens, type Quantity, type Span } from '../shop-policy/claim-values.ts';

type Value = { kind: 'quantity'; amount: Quantity } | { kind: 'clock'; open: number; close: number };

interface Token extends Span {
  /** The word, lower case; undefined for a value. */
  word?: string;
  value?: Value;
  /** First token of a sentence: the block's first, or after ". ! ? …" and a space. */
  sentenceStart: boolean;
  /** After a comma or semicolon. */
  clauseStart: boolean;
}

interface Mention {
  words: string[];
  /** The value kind that must be near the words; undefined when the words alone are a mention. */
  valueKind?: Value['kind'];
  /** Furthest distance, in tokens, between the words and that value. */
  window: number;
}

export interface PolicyClaim {
  text: string;
  tokens: Token[];
  mentions: Mention[];
}

export interface ClaimMention {
  /** The claim sentence as src/data/shop-policy.json writes it. */
  claim: string;
  /** The words (and value) found. */
  match: string;
  /** Up to 60 characters around the match. */
  context: string;
}

const WORD = /[\p{L}\p{N}]+/gu;
const SENTENCE_END = /[.!?…]\S*\s/u;
const CLAUSE_MARK = /[,;]/u;

/** Tokens of normalized `text`: its values first (ranges, then marked times, then quantities), then the words outside them. */
function tokenize(text: string): Token[] {
  const spans: (Span & { value?: Value; word?: string })[] = [];
  const free = (s: Span) => !spans.some((v) => s.start < v.end && v.start < s.end);
  for (const r of timeRanges(text)) if (free(r)) spans.push({ start: r.start, end: r.end, value: { kind: 'clock', open: r.open, close: r.close } });
  for (const t of timeTokens(text)) if (t.marked && free(t)) spans.push({ start: t.start, end: t.end, value: { kind: 'clock', open: t.minutes, close: t.minutes } });
  for (const q of quantities(text)) if (free(q)) spans.push({ start: q.start, end: q.end, value: { kind: 'quantity', amount: { n: q.n, unit: q.unit } } });
  const values = spans.length;
  for (const m of text.matchAll(WORD)) {
    const span = { start: m.index, end: m.index + m[0].length };
    if (spans.slice(0, values).every((v) => span.end <= v.start || v.end <= span.start)) spans.push({ ...span, word: m[0] });
  }
  spans.sort((a, b) => a.start - b.start);
  return spans.map((s, i) => {
    const gap = i === 0 ? '' : text.slice(spans[i - 1].end, s.start);
    return { ...s, sentenceStart: i === 0 || SENTENCE_END.test(gap), clauseStart: i > 0 && CLAUSE_MARK.test(gap) };
  });
}

function sameToken(a: Token, b: Token): boolean {
  if (a.word !== undefined || b.word !== undefined) return a.word === b.word;
  const [x, y] = [a.value!, b.value!];
  if (x.kind === 'quantity' && y.kind === 'quantity') return sameAmount(x.amount, y.amount);
  return x.kind === 'clock' && y.kind === 'clock' && x.open === y.open && x.close === y.close;
}

/** Words of `tokens` from `from` while they are words of one clause, going by `step` (+1 / -1). */
function wordRun(tokens: Token[], from: number, step: 1 | -1): string[] {
  const run: string[] = [];
  for (let i = from; i >= 0 && i < tokens.length && tokens[i].word !== undefined; i += step) {
    run.push(tokens[i].word!);
    if ((step === 1 ? tokens[i + 1]?.clauseStart : tokens[i].clauseStart)) break;
  }
  return step === 1 ? run : run.reverse();
}

/** A claim sentence with the mentions derived from it. */
export function compileClaim(text: string): PolicyClaim {
  const normal = normalize(text);
  const tokens = tokenize(normal);
  const mentions = new Map<string, Mention>();
  const add = (m: Mention) => {
    if (m.words.length > 0) mentions.set(`${m.valueKind ?? ''}:${m.words.join(' ')}`, m);
  };
  for (let i = 0; i + 3 <= tokens.length; i++) {
    const run = tokens.slice(i, i + 3);
    if (run.every((t) => t.word !== undefined)) add({ words: run.map((t) => t.word!), window: 0 });
  }
  const valueAt = tokens.flatMap((t, i) => (t.value ? [i] : []));
  if (valueAt.length === 0) {
    const clauses: string[][] = [[]];
    for (const t of tokens) {
      if (t.clauseStart) clauses.push([]);
      clauses.at(-1)!.push(t.word!);
    }
    for (const words of clauses) add({ words: words.slice(-2), window: 0 });
    for (const m of normal.matchAll(/\(([^)]*)\)/gu)) for (const w of m[1].match(WORD) ?? []) add({ words: [w], window: 0 });
  } else {
    for (const i of valueAt) {
      const kind = tokens[i].value!.kind;
      if (!tokens[i].clauseStart) add({ words: wordRun(tokens, i - 1, -1), valueKind: kind, window: tokens.length });
      if (!tokens[i + 1]?.clauseStart) add({ words: wordRun(tokens, i + 1, 1), valueKind: kind, window: tokens.length });
    }
  }
  return { text, tokens, mentions: [...mentions.values()] };
}

export const compileClaims = (texts: readonly string[]): PolicyClaim[] => texts.map(compileClaim);

/** Mentions of `claims` in one block of text that are not the claim as stated (see the header). */
export function findClaimMentions(block: string, claims: readonly PolicyClaim[]): ClaimMention[] {
  const normal = normalize(block);
  // Offsets are in `normal`; it shows the original letters whenever lower-casing kept the length.
  const shown = normal.length === block.length ? block : normal;
  const tokens = tokenize(normal);
  const stated = tokens.map(() => false);
  for (const claim of claims) {
    const n = claim.tokens.length;
    for (let i = 0; i + n <= tokens.length; i++) {
      if (!tokens[i].sentenceStart || (i + n < tokens.length && !tokens[i + n].sentenceStart)) continue;
      if (claim.tokens.every((t, k) => sameToken(t, tokens[i + k]))) stated.fill(true, i, i + n);
    }
  }
  const out: ClaimMention[] = [];
  for (const claim of claims) {
    const hit = firstMention(tokens, stated, claim);
    if (!hit) continue;
    const [start, end] = [tokens[hit[0]].start, tokens[hit[1]].end];
    out.push({ claim: claim.text, match: shown.slice(start, end), context: shown.slice(Math.max(0, start - 60), end + 60).trim() });
  }
  return out;
}

/** First and last token index of the first mention of `claim` in `tokens` outside stated claims. */
function firstMention(tokens: Token[], stated: boolean[], claim: PolicyClaim): [number, number] | undefined {
  for (const m of claim.mentions) {
    const n = m.words.length;
    for (let i = 0; i + n <= tokens.length; i++) {
      const ok = m.words.every((w, k) => !stated[i + k] && tokens[i + k].word === w && (k === 0 || !tokens[i + k].sentenceStart));
      if (!ok) continue;
      if (m.valueKind === undefined) return [i, i + n - 1];
      const last = i + n - 1;
      for (let j = Math.max(0, i - m.window); j <= Math.min(tokens.length - 1, last + m.window); j++) {
        if (j >= i && j <= last) continue;
        if (!stated[j] && tokens[j].value?.kind === m.valueKind) return [Math.min(i, j), Math.max(last, j)];
      }
    }
  }
  return undefined;
}
