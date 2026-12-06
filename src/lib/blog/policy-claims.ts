// Policy and price claims of a blog post, compared with the shop's confirmed claims
// (src/data/shop-policy.json, read through confirmedClaimTexts() and policyPageTitles()). Pure: the
// caller passes the claim sentences, page titles and other wordings of a claim, so tests can use the
// real data or their own. Nothing here names a policy topic: every word looked for comes from the
// claim sentences and the policy page titles, so a claim added to the JSON is guarded with no change
// to this file. Other wordings (src/lib/shop-policy/nationwide-delivery.ts: "Shop ship toàn quốc.")
// are more sentences that state a claim (1); mentions and anchors still come from the claim only.
//
// Text is read as tokens: words (runs of letters and digits, compared lower case) and values read by
// src/lib/shop-policy/claim-values.ts (a quantity "N năm/tháng/tuần/ngày/giờ", a clock time or an
// open-close range in any notation, a percentage, a sum of money). Two values are equal when they
// are the same amount or the same hours, so a claim may be written with its value in another
// notation and still be the claim. The units of those values are the gate's one hand-written list
// (claim-values.ts says why); the words are all derived.
//
// 1. Stated claims pass. A claim's tokens found in a block (paragraph, list item, heading, table
//    cell, frontmatter string) starting at the block's start or right after a sentence end
//    (". ! ? …" then a space) and ending at the block's end or right before the next sentence are
//    whole, unless a "?" ends that sentence (the claim asked as a question does not state it). Anything
//    the claim as the data states it (a claim is one sentence, the schema says), or one of its other
//    wordings, and are left out whole, unless a "?" ends that sentence (the claim asked as a
//    question does not state it). Anything glued to it in the same sentence ("Không " before, ", 2
//    năm cho nệm" after, "Lưu ý: " before) keeps it a mention of the claim, not the claim.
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
// 3. Numbers the data does not write. A value (any kind above) outside stated claims that no claim
//    writes (same amount; same hours; a lone hour equal to an opening or closing hour of the data)
//    is blocked when an anchor of a claim stands in the same clause (no ". ! ? …", "," or ";"
//    between them), reported with that claim. Anchors, derived from the data:
//    - for a claim with a value: every two consecutive words of the run next to the value ("bảo
//      hành", "đổi mới", "mở cửa"), and the word opening the run before it ("đổi": "Đổi trả trong
//      30 ngày.");
//    - for a claim without a value: the last two words of each part and its last word ("đặt cọc",
//      "cọc": "Tiền cọc 30%."), and each word in its brackets;
//    - for each policy page title: its last two words ("giao hàng"), reported with the title;
//    - a one-word anchor only when no other claim sentence has the word ("đơn", "nhận" are not).
//    A number of any other unit (120 cm, 25 mm, inox 304, 4 ghế) is not a value and never compared.
// Known leftovers: a policy topic the claims share none of these word runs with (a synonym, a lone
// word such as "showroom" with no number and without the words the claim puts before it, a topic
// the data has no claim for, "Hoàn tiền 100%.", "Giao trong 24 giờ." without "hàng") passes; so does
// a mention cut between two blocks. A policy sentence with no number ("Đổi trả dễ dàng.") passes
// unless it holds a mention (2): rule 3 only compares numbers. Rule 3 cannot tell whose hours or
// period a sentence gives, so "Quán mở cửa từ 6h đến 22h" (the reader's café) is blocked like the
// shop's own hours.
import { amounts, normalize, quantities, sameAmount, timeRanges, timeTokens, type Quantity, type Span } from '../shop-policy/claim-values.ts';

type Value =
  | { kind: 'quantity'; amount: Quantity }
  | { kind: 'clock'; open: number; close: number }
  | { kind: 'amount'; amount: Quantity };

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
  /** The claim sentence, or the title of a policy page for a topic that only has anchors. */
  text: string;
  /** Empty for a topic: a title is never stated, it only names what the page's claims are about. */
  tokens: Token[];
  /** Tokens of each other sentence that states the claim, as the caller gave them. */
  wordings: Token[][];
  mentions: Mention[];
  /** Word runs that put a number in the same clause on this claim's topic (see the header, 3). */
  anchors: string[][];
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

/** Tokens of normalized `text`: its values first (ranges, marked times, quantities, shares and sums), then the words outside them. */
function tokenize(text: string): Token[] {
  const spans: (Span & { value?: Value; word?: string })[] = [];
  const free = (s: Span) => !spans.some((v) => s.start < v.end && v.start < s.end);
  for (const r of timeRanges(text)) if (free(r)) spans.push({ start: r.start, end: r.end, value: { kind: 'clock', open: r.open, close: r.close } });
  for (const t of timeTokens(text)) if (t.marked && free(t)) spans.push({ start: t.start, end: t.end, value: { kind: 'clock', open: t.minutes, close: t.minutes } });
  for (const q of quantities(text)) if (free(q)) spans.push({ start: q.start, end: q.end, value: { kind: 'quantity', amount: { n: q.n, unit: q.unit } } });
  for (const a of amounts(text)) if (free(a)) spans.push({ start: a.start, end: a.end, value: { kind: 'amount', amount: { n: a.n, unit: a.unit } } });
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

function sameValue(x: Value, y: Value): boolean {
  if (x.kind === 'quantity' && y.kind === 'quantity') return sameAmount(x.amount, y.amount);
  if (x.kind === 'amount' && y.kind === 'amount') return x.amount.n === y.amount.n && x.amount.unit === y.amount.unit;
  return x.kind === 'clock' && y.kind === 'clock' && x.open === y.open && x.close === y.close;
}

function sameToken(a: Token, b: Token): boolean {
  if (a.word !== undefined || b.word !== undefined) return a.word === b.word;
  return sameValue(a.value!, b.value!);
}

/** Whether `v` is a value the data writes: the same amount, the same hours, or one hour of the data's hours. */
function inData(v: Value, data: readonly Value[]): boolean {
  if (v.kind === 'clock' && v.open === v.close) return data.some((d) => d.kind === 'clock' && (d.open === v.open || d.close === v.open));
  return data.some((d) => sameValue(v, d));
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

/** A claim sentence with the mentions and anchors derived from it. */
export function compileClaim(text: string): PolicyClaim {
  const normal = normalize(text);
  const tokens = tokenize(normal);
  const mentions = new Map<string, Mention>();
  const anchors = new Map<string, string[]>();
  const add = (m: Mention) => {
    if (m.words.length > 0) mentions.set(`${m.valueKind ?? ''}:${m.words.join(' ')}`, m);
  };
  const anchor = (words: string[]) => {
    if (words.length > 0) anchors.set(words.join(' '), words);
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
    for (const words of clauses) {
      add({ words: words.slice(-2), window: 0 });
      anchor(words.slice(-2));
      anchor(words.slice(-1));
    }
    for (const m of normal.matchAll(/\(([^)]*)\)/gu)) {
      for (const w of m[1].match(WORD) ?? []) {
        add({ words: [w], window: 0 });
        anchor([w]);
      }
    }
  } else {
    for (const i of valueAt) {
      const kind = tokens[i].value!.kind;
      const before = tokens[i].clauseStart ? [] : wordRun(tokens, i - 1, -1);
      const after = tokens[i + 1]?.clauseStart ? [] : wordRun(tokens, i + 1, 1);
      add({ words: before, valueKind: kind, window: tokens.length });
      add({ words: after, valueKind: kind, window: tokens.length });
      // Every two consecutive words of the runs (the word itself for a one-word run), and the
      // word that opens the run before the value.
      for (const run of [before, after]) for (let k = 0; k < Math.max(1, run.length - 1); k++) anchor(run.slice(k, k + 2));
      anchor(before.slice(0, 1));
    }
  }
  return { text, tokens, wordings: [], mentions: [...mentions.values()], anchors: [...anchors.values()] };
}

/** The title of a policy page as a topic: its last two words are an anchor; it has no mention and is never stated. */
export function compileTopic(title: string): PolicyClaim {
  const words = normalize(title).match(WORD) ?? [];
  return { text: title, tokens: [], wordings: [], mentions: [], anchors: words.length > 0 ? [words.slice(-2)] : [] };
}

/**
 * The claims of `texts`, then the topics of the policy page titles `topics`. A one-word anchor is
 * kept only when no other claim sentence has the word ("cọc", "showroom"): a word several claims
 * share ("đơn", "nhận") is the topic of none of them. `wordings` maps a claim sentence to other
 * sentences that state it.
 */
export function compileClaims(texts: readonly string[], topics: readonly string[] = [], wordings: ReadonlyMap<string, readonly string[]> = new Map()): PolicyClaim[] {
  const claims = [...texts.map(compileClaim), ...topics.map(compileTopic)];
  const claimsWith = new Map<string, number>();
  for (const text of texts) for (const w of new Set(normalize(text).match(WORD))) claimsWith.set(w, (claimsWith.get(w) ?? 0) + 1);
  return claims.map((c) => ({
    ...c,
    wordings: (wordings.get(c.text) ?? []).map((w) => tokenize(normalize(w))),
    anchors: c.anchors.filter((a) => a.length > 1 || (claimsWith.get(a[0]) ?? 0) <= 1),
  }));
}

/** Mentions of `claims` in one block of text that are not the claim as stated (see the header). */
export function findClaimMentions(block: string, claims: readonly PolicyClaim[]): ClaimMention[] {
  const normal = normalize(block);
  // Offsets are in `normal`; it shows the original letters whenever lower-casing kept the length.
  const shown = normal.length === block.length ? block : normal;
  const tokens = tokenize(normal);
  const stated = tokens.map(() => false);
  for (const claim of claims) {
      // A claim is a statement: the same words asked as a question are not it.
    for (const form of [claim.tokens, ...claim.wordings]) {
      const n = form.length;
      for (let i = 0; n > 0 && i + n <= tokens.length; i++) {
        if (!tokens[i].sentenceStart || (i + n < tokens.length && !tokens[i + n].sentenceStart)) continue;
        // A claim is a statement: the same words asked as a question are not it.
        if (/^\S*\?/u.test(normal.slice(tokens[i + n - 1].end))) continue;
        if (form.every((t, k) => sameToken(t, tokens[i + k]))) stated.fill(true, i, i + n);
      }
    }
  }
  const data = claims.flatMap((c) => c.tokens.flatMap((t) => (t.value ? [t.value] : [])));
  const out: ClaimMention[] = [];
  for (const claim of claims) {
    const hit = firstMention(tokens, stated, claim) ?? firstForeignNumber(tokens, stated, claim, data);
    if (!hit) continue;
    const [start, end] = [tokens[hit[0]].start, tokens[hit[1]].end];
    out.push({ claim: claim.text, match: shown.slice(start, end), context: shown.slice(Math.max(0, start - 60), end + 60).trim() });
  }
  return out;
}

/**
 * First and last token index of the first anchor of `claim` in the same clause as a value the data
 * does not write, both outside stated claims (see the header, 3).
 */
function firstForeignNumber(tokens: Token[], stated: boolean[], claim: PolicyClaim, data: readonly Value[]): [number, number] | undefined {
  const clause: number[] = [];
  tokens.forEach((t, i) => clause.push(i === 0 ? 0 : clause[i - 1] + (t.sentenceStart || t.clauseStart ? 1 : 0)));
  for (let j = 0; j < tokens.length; j++) {
    const v = tokens[j].value;
    if (!v || stated[j] || inData(v, data)) continue;
    for (const words of claim.anchors) {
      const n = words.length;
      for (let i = 0; i + n <= tokens.length; i++) {
        if (clause[i] !== clause[j] || clause[i + n - 1] !== clause[j]) continue;
        if (words.every((w, k) => !stated[i + k] && tokens[i + k].word === w)) return [Math.min(i, j), Math.max(i + n - 1, j)];
      }
    }
  }
  return undefined;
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
