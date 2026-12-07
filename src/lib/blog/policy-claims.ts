// Policy and price claims of a blog post, compared with the shop's confirmed claims
// (src/data/shop-policy.json, read through confirmedClaimTexts() and policyPageTitles()). Pure: the
// caller passes the claim sentences, page titles and other wordings of a claim, so tests can use the
// real data or their own. Every word looked for in rules 1–3 comes from the claim sentences and the
// policy page titles, so a claim added to the JSON is guarded with no change to this file; rule 4
// adds one short hand-written list of service words, rule 5 a few joining words, and rule 6 reads
// the data's optional list of services the shop does not offer. Other wordings
// (src/lib/shop-policy/nationwide-delivery.ts: "Shop ship toàn quốc.") are more sentences that
// state a claim (1); mentions and anchors still come from the claim only.
//
// Text is read as tokens: words (runs of letters and digits, compared lower case) and values read by
// src/lib/shop-policy/claim-values.ts and number-tokens.ts (a period in hours, days, weeks, months or
// years, a clock time or an open-close range in any notation, a percentage, a sum of money, a
// distance; digits, grouped digits or words: "48h", "500.000₫", "50 phần trăm", "ba ngày", "1tr",
// "5km"). Two values are equal when they are the same amount or the same hours, so a claim may be
// written with its value in another notation and still be the claim. The units of those values are
// a hand-written list (number-tokens.ts says why).
//
// 1. Stated claims pass. A claim's tokens found in a block (paragraph, list item, heading, table
//    cell, frontmatter string) starting at the block's start or right after a sentence end
//    (". ! ? ？ …" then a space) and ending at the block's end or right before the next sentence are
//    the claim as the data states it (a claim is one sentence, the schema says), or one of its other
//    wordings, and are left out whole, unless a "?" or "？" ends that sentence, glued or after a
//    space (the claim asked as a question does not state it). Anything glued to it in the same
//    sentence ("Không " before, ", 2 năm cho nệm" after, "Lưu ý: " before) keeps it a mention of
//    the claim, not the claim.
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
// 4. Service sentences. A sentence (outside stated claims) holding a shop service word ("giao",
//    "ship", "vận chuyển", "cước", "đổi", "trả", "hoàn", "bảo hành", "cọc", "thanh toán", "giảm",
//    "giá", "phí", "ưu đãi", "khuyến mãi") may give no value but one a claim writes, compared
//    strictly: the same amount or the same open-close hours, never a lone hour ("Giao hàng lúc
//    8 giờ." is blocked). Every other value of that sentence is blocked, whatever clause it stands
//    in ("Đổi trả, trong 30 ngày.", "Hoàn tiền 100%.", "Giao trong 2 tuần."). The value is matched
//    claim by claim: it passes only when one claim writes it and that claim holds, as its own
//    words, every service word of the value's clause (of the value's sentence when the clause has
//    none). The exchange claim (`exchange7Days`) gives its period to "Đổi hàng trong …" ("hàng" is
//    no service word) but not to "Đổi trả trong …" ("trả" is not in that claim), "Hoàn tiền trong
//    …" or "Bảo hành …" with that period; the warranty claim (`warranty`) does not give its period
//    to "Đổi mới trong …". A claim with no service word of its own (the hours of `warehouseHours`
//    and `consultationHours`) gives its value to any service sentence, as before. The topic is the
//    claim's own words, no list of topics. The service word list is written by hand because the
//    data cannot give it: the claims name what the shop promises, not the words a writer uses for
//    what it does not promise ("ship", "cước", "hoàn", "giảm", "phí", "ưu đãi"), and the other claim
//    words ("kho", "nhận", "đơn") are not services.
// 5. Policy questions. A sentence ending with "?" or "？" (glued or after a space) is a policy
//    question when it holds a policy phrase of two words or more, matched word by word: a service
//    word of 4 of several words
//    ("bảo hành", "vận chuyển", "thanh toán"), two one-word service words of 4 side by side ("đổi
//    trả", "giảm giá"), or an anchor of a claim (3) of two words or more that holds a service word
//    or none of the joining words "trong", "mới", "cho", "và", "hoặc", "khi" ("giá sỉ", "đổi mới",
//    "đặt cọc", "giao hàng", "có showroom"; not "mới trong"). One word alone is no policy: it is
//    also part of other compounds ("bảo vệ", "hoàn toàn", "thay đổi", "trao đổi", "kho", "sẵn"), so
//    "Hoàn tiền không?", "Ship bao lâu?", "Cọc bao nhiêu?" pass (a known gap). A policy question
//    passes only when the very next sentence is a claim stated whole (1, or one of its other
//    wordings) holding every policy phrase of the question. The next sentence is the next one in
//    the block, or the first sentence of the next block with words (a heading then its paragraph,
//    the next table cell, the next list item, an FAQ question then its answer: the frontmatter
//    strings come first, title, seoTitle, description, then each q and its a). "## Bảo hành bao
//    lâu?" then the warranty claim as the data writes it passes; the question alone, or answered
//    by the exchange claim or by "Bảo hành" with another period, is blocked (`policy-claim`, with
//    the claim whose anchor it holds).
// 6. Services the shop does not offer. The caller passes a list of `{ id, phrases }` (the optional
//    `notOffered` of src/data/shop-policy.json, read by notOfferedServices(); empty when the data
//    has none). A phrase found in a block outside stated claims, its words in one sentence, is
//    blocked (`policy-not-offered`, with the id): "Ghé showroom." once "showroom" is listed. An empty
//    list blocks nothing more. Phrases are read as tokens like the claims (case, spacing and the
//    punctuation between two words do not matter: "giao, lắp" is "giao lắp").
// Prices (3 and 4): a sum equal to a catalog price the caller passes (the build's catalog, every
// model's and option's "từ" price) is no foreign value when the word "giá" stands in its clause and
// the sentence is about a product: no word of a delivery, an installation, a deposit or a fee
// ("vận chuyển", "giao", "ship", "lắp đặt", "cọc", "phí", "cước") in it. "Ghế giá từ X đồng." passes;
// the same sum as a deposit or a fee ("Tiền cọc X đồng.", "Giá vận chuyển X đồng.") is still blocked.
// Market reference prices (3 and 4): a sum of money in đồng is no foreign value when its sentence
// names it as a market reference ("tham khảo" or "thị trường") and holds no word of a delivery, an
// installation or a deposit ("vận chuyển", "giao", "ship", "lắp đặt", "cọc", "cước"): "Bộ mini giá
// tham khảo 400.000–900.000 đồng." and "Chi phí bàn ghế trên thị trường từ 15 triệu." pass, so a
// post can compare market prices, while "Phí ship tham khảo 200.000đ." and "Tiền cọc thị trường
// 1 triệu." are still blocked. Only sums are let through: a period, hour, percentage or distance
// in the same sentence is checked as before ("Giá tham khảo, đổi trả 30 ngày." is blocked).
// Known leftovers: a policy topic with no number, none of the claims' word runs, no service word
// and no phrase of the not-offered list (6) passes (a synonym, a lone word such as "showroom" while
// the list does not have it); so does a mention or a phrase cut between two blocks ("Giao" / "lắp
// tận quán."). A policy sentence with no number ("Đổi trả dễ dàng.", "Tiền cọc tuỳ đơn.") passes
// unless it holds a mention (2) or a listed phrase (6): rules 3 and 4 only compare numbers. A
// question whose only policy word is one service word passes (5). Rules 3 and 4 cannot tell whose
// hours or period a sentence gives, so "Quán mở cửa từ 6h đến 22h" (the reader's café) is blocked
// like the shop's own hours, and a sentence that only shares a service word with a policy ("Hoàn
// thiện trong 3 ngày.", "Sau 2 năm, quán nên đổi mới bàn ghế.") is blocked too: the stricter side.
// tests/blog-gate-old-vs-new.test.mjs lists every leftover among the old keyword topics' sentences
// with its reason.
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

export interface ForeignValue {
  /** The value as written. */
  match: string;
  /** The service word of its sentence. */
  service: string;
  /** Up to 60 characters around the value. */
  context: string;
}

const WORD = /[\p{L}\p{N}]+/gu;
const SENTENCE_END = /[.!?？…]\S*\s/u;
/** A question mark right after a token: glued to it with marks between ("?", ")?") or after spaces ("năm ?"), ASCII or full-width. */
const QUESTION_MARK = /^\S*?\s*[?？]/u;
const CLAUSE_MARK = /[,;]/u;
/** The word that makes a sum a product price when a catalog price is written with it. */
const PRICE_WORD = 'giá';
/** Words of a delivery, an installation, a deposit or a fee: a sentence with one is no product price, whatever sum it gives. */
const NOT_PRODUCT_WORDS: readonly string[][] = ['vận chuyển', 'giao', 'ship', 'lắp đặt', 'cọc', 'phí', 'cước'].map((w) => w.split(' '));
/** Shop service words (see the header, 4): a sentence with one gives no value the data or the catalog does not. */
const SERVICE_WORDS: readonly string[][] = [
  'giao', 'ship', 'vận chuyển', 'cước', 'đổi', 'trả', 'hoàn', 'bảo hành', 'cọc', 'thanh toán', 'giảm', PRICE_WORD, 'phí', 'ưu đãi', 'khuyến mãi',
].map((w) => w.split(' '));

/** Tokens of normalized `text`: its values first (ranges, marked times, then periods, shares, sums and distances), then the words outside them. */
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

/** A block read for the checks: its tokens, which of them belong to a claim stated whole, and the clause and sentence of each. */
interface ReadBlock {
  /** The block normalized, with the original letters whenever lower-casing kept the length (offsets are in the normalized text). */
  shown: string;
  tokens: Token[];
  stated: boolean[];
  /** The claim each stated token belongs to. */
  statedBy: (PolicyClaim | undefined)[];
  clause: number[];
  sentence: number[];
  /** Values the claims write. */
  data: Value[];
}

function readBlock(block: string, claims: readonly PolicyClaim[]): ReadBlock {
  const normal = normalize(block);
  const shown = normal.length === block.length ? block : normal;
  const tokens = tokenize(normal);
  const stated = tokens.map(() => false);
  const statedBy: (PolicyClaim | undefined)[] = tokens.map(() => undefined);
  for (const claim of claims) {
    for (const form of [claim.tokens, ...claim.wordings]) {
      const n = form.length;
      for (let i = 0; n > 0 && i + n <= tokens.length; i++) {
        if (!tokens[i].sentenceStart || (i + n < tokens.length && !tokens[i + n].sentenceStart)) continue;
        // A claim is a statement: the same words asked as a question are not it.
        if (QUESTION_MARK.test(normal.slice(tokens[i + n - 1].end))) continue;
        if (form.every((t, k) => sameToken(t, tokens[i + k]))) {
          stated.fill(true, i, i + n);
          statedBy.fill(claim, i, i + n);
        }
      }
    }
  }
  const clause: number[] = [];
  const sentence: number[] = [];
  tokens.forEach((t, i) => {
    clause.push(i === 0 ? 0 : clause[i - 1] + (t.sentenceStart || t.clauseStart ? 1 : 0));
    sentence.push(i === 0 ? 0 : sentence[i - 1] + (t.sentenceStart ? 1 : 0));
  });
  const data = claims.flatMap((c) => c.tokens.flatMap((t) => (t.value ? [t.value] : [])));
  return { shown, tokens, stated, statedBy, clause, sentence, data };
}

/** Whether token `j` is a sum equal to a catalog price with the word "giá" in its clause and no delivery, installation, deposit or fee word in its sentence ("Ghế giá từ X đồng"). */
function isCatalogPrice(read: ReadBlock, j: number, prices: readonly number[]): boolean {
  const { tokens, clause, sentence } = read;
  const v = tokens[j].value;
  if (v?.kind !== 'amount' || v.amount.unit !== 'đồng' || !prices.includes(v.amount.n)) return false;
  if (!tokens.some((t, i) => clause[i] === clause[j] && t.word === PRICE_WORD)) return false;
  return !NOT_PRODUCT_WORDS.some((words) => tokens.some((_, i) => words.every((w, k) => sentence[i + k] === sentence[j] && tokens[i + k]?.word === w)));
}

/** Words that name a sum as a market price, not the shop's (see the header, market reference prices). */
const REFERENCE_WORDS: readonly string[][] = ['tham khảo', 'thị trường'].map((w) => w.split(' '));
/** Words of a delivery, an installation or a deposit: a sentence with one gives no reference price. */
const NOT_REFERENCE_WORDS: readonly string[][] = ['vận chuyển', 'giao', 'ship', 'lắp đặt', 'cọc', 'cước'].map((w) => w.split(' '));

/** Whether token `j` is a sum in đồng whose sentence names it as a market reference price and is about no delivery, installation or deposit. */
function isReferencePrice(read: ReadBlock, j: number): boolean {
  const { tokens, sentence } = read;
  const v = tokens[j].value;
  if (v?.kind !== 'amount' || v.amount.unit !== 'đồng') return false;
  const inSentence = (words: readonly string[]) => tokens.some((_, i) => words.every((w, k) => sentence[i + k] === sentence[j] && tokens[i + k]?.word === w));
  return REFERENCE_WORDS.some(inSentence) && !NOT_REFERENCE_WORDS.some(inSentence);
}

/** Mentions of `claims` in one block of text that are not the claim as stated (see the header, 1–3); `prices` are the catalog's prices in đồng. */
export function findClaimMentions(block: string, claims: readonly PolicyClaim[], prices: readonly number[] = []): ClaimMention[] {
  const read = readBlock(block, claims);
  const allowed = (j: number) => inData(read.tokens[j].value!, read.data) || isCatalogPrice(read, j, prices) || isReferencePrice(read, j);
  const out: ClaimMention[] = [];
  for (const claim of claims) {
    const hit = firstMention(read.tokens, read.stated, claim) ?? firstForeignNumber(read, claim, allowed);
    if (!hit) continue;
    const [start, end] = [read.tokens[hit[0]].start, read.tokens[hit[1]].end];
    out.push({ claim: claim.text, match: read.shown.slice(start, end), context: read.shown.slice(Math.max(0, start - 60), end + 60).trim() });
  }
  return out;
}

/**
 * Values of a sentence holding a shop service word that neither the claims write nor the catalog
 * prices (see the header, 4): every one, in text order, outside stated claims.
 */
export function findForeignServiceValues(block: string, claims: readonly PolicyClaim[], prices: readonly number[] = []): ForeignValue[] {
  const read = readBlock(block, claims);
  const { tokens, stated, sentence, clause, shown } = read;
  const serviceIn = new Map<number, string>();
  /** Every service word outside stated claims: its words and its first token. */
  const hits: { words: string[]; at: number }[] = [];
  for (const words of SERVICE_WORDS) {
    for (let i = 0; i + words.length <= tokens.length; i++) {
      if (sentence[i + words.length - 1] !== sentence[i]) continue;
      if (!words.every((w, k) => !stated[i + k] && tokens[i + k].word === w)) continue;
      hits.push({ words, at: i });
      if (!serviceIn.has(sentence[i])) serviceIn.set(sentence[i], words.join(' '));
    }
  }
  const out: ForeignValue[] = [];
  tokens.forEach((t, j) => {
    const service = serviceIn.get(sentence[j]);
    if (!t.value || stated[j] || service === undefined) return;
    if (isCatalogPrice(read, j, prices) || isReferencePrice(read, j)) return;
    // The service words of the value's clause, or of its sentence when the clause has none.
    const inClause = hits.filter((h) => clause[h.at] === clause[j]);
    const scope = (inClause.length > 0 ? inClause : hits.filter((h) => sentence[h.at] === sentence[j])).map((h) => h.words);
    if (claims.some((c) => claimGives(c, t.value!, scope))) return;
    out.push({ match: shown.slice(t.start, t.end), service, context: shown.slice(Math.max(0, t.start - 60), t.end + 60).trim() });
  });
  return out;
}

/** The word lists of `claim`: the claim sentence and each other wording of it. */
function claimForms(claim: PolicyClaim): string[][] {
  return [claim.tokens, ...claim.wordings].map((form) => form.flatMap((t) => (t.word === undefined ? [] : [t.word])));
}

/** Whether `words` stand one after another in one of `forms`. */
function inForms(forms: readonly (readonly (string | undefined)[])[], words: readonly string[]): boolean {
  return forms.some((f) => f.some((_, i) => words.every((w, k) => f[i + k] === w)));
}

/**
 * Whether `claim` gives `value` to a sentence whose service words are `scope` (see the header, 4):
 * the claim writes the same value, and either has no service word itself (hours) or holds every
 * word of `scope`.
 */
function claimGives(claim: PolicyClaim, value: Value, scope: readonly string[][]): boolean {
  if (!claim.tokens.some((t) => t.value && sameValue(t.value, value))) return false;
  const forms = claimForms(claim);
  if (!SERVICE_WORDS.some((w) => inForms(forms, w))) return true;
  return scope.every((w) => inForms(forms, w));
}

export interface PolicyQuestion {
  /** The question as written. */
  match: string;
  /** Up to 60 characters around it. */
  context: string;
  /** The claim (or policy page title) whose anchor the question holds; undefined when it only holds a service word. */
  claim?: string;
}

/** One-word service words: in a question, a policy topic only when two stand together ("đổi trả"), never alone ("thay đổi", "hoàn toàn"). */
const ONE_WORD_SERVICES = new Set(SERVICE_WORDS.filter((w) => w.length === 1).map((w) => w[0]));
/** Words that join a phrase without naming anything: an anchor holding one and no service word names no policy in a question ("mới trong"). */
const FUNCTION_WORDS = new Set(['trong', 'mới', 'cho', 'và', 'hoặc', 'khi']);

/** Whether a claim anchor names a policy in a question (see the header, 5): two words or more, with a service word or no function word. */
function isPolicyPhrase(anchor: readonly string[]): boolean {
  if (anchor.length < 2) return false;
  return SERVICE_WORDS.some((w) => inForms([anchor], w)) || !anchor.some((w) => FUNCTION_WORDS.has(w));
}

/**
 * The policy phrases of a question's tokens `words` (undefined for a value), each of two words or
 * more: a service word of several words ("bảo hành"), two one-word service words side by side
 * ("đổi trả"), and a policy anchor of the claims `anchored` ("giá sỉ", "đổi mới").
 */
function policyPhrases(words: readonly (string | undefined)[], anchored: readonly PolicyClaim[]): string[][] {
  const found = new Map<string, string[]>();
  const add = (phrase: string[]) => found.set(phrase.join(' '), phrase);
  for (const w of SERVICE_WORDS) if (w.length > 1 && inForms([words], w)) add([...w]);
  words.forEach((w, i) => {
    const next = words[i + 1];
    if (w !== undefined && next !== undefined && ONE_WORD_SERVICES.has(w) && ONE_WORD_SERVICES.has(next)) add([w, next]);
  });
  for (const c of anchored) for (const a of c.anchors) if (isPolicyPhrase(a) && inForms([words], a)) add(a);
  return [...found.values()];
}

/**
 * Questions about a policy that the very next sentence does not answer with a stated claim on the
 * same topic (see the header, 5). `blocks` are the post's blocks in reading order (frontmatter
 * strings, then the body); the next sentence may be the first of the next block that has words.
 */
export function findUnansweredPolicyQuestions(blocks: readonly string[], claims: readonly PolicyClaim[]): PolicyQuestion[] {
  const sentences: { read: ReadBlock; from: number; to: number }[] = [];
  for (const block of blocks) {
    const read = readBlock(block, claims);
    read.tokens.forEach((t, i) => {
      if (i === 0 || t.sentenceStart) sentences.push({ read, from: i, to: i });
      else sentences.at(-1)!.to = i;
    });
  }
  const out: PolicyQuestion[] = [];
  sentences.forEach(({ read, from, to }, k) => {
    const { tokens, shown } = read;
    const mark = QUESTION_MARK.exec(shown.slice(tokens[to].end));
    if (!mark) return;
    const words = tokens.slice(from, to + 1).map((t) => t.word);
    const anchored = claims.filter((c) => c.anchors.some((a) => isPolicyPhrase(a) && inForms([words], a)));
    const topic = policyPhrases(words, anchored);
    if (topic.length === 0) return;
    const next = sentences[k + 1];
    const answer = next?.read.statedBy[next.from];
    if (answer && topic.every((w) => inForms(claimForms(answer), w))) return;
    const [start, end] = [tokens[from].start, tokens[to].end + mark[0].length];
    out.push({ match: shown.slice(start, end), context: shown.slice(Math.max(0, start - 60), end + 60).trim(), claim: anchored[0]?.text });
  });
  return out;
}

/** A service the shop does not offer: its id and the phrases a writer uses for it (src/lib/shop-policy/shop-policy.ts, `notOffered`). */
export interface NotOfferedService {
  id: string;
  phrases: readonly string[];
}

export interface NotOfferedMention {
  /** The id of the service. */
  id: string;
  /** The phrase as written. */
  match: string;
  /** Up to 60 characters around it. */
  context: string;
}

/**
 * Phrases of services the shop does not offer in one block, outside stated claims, each within one
 * sentence (see the header, 6): the first of each phrase, in the order `services` lists them. An
 * empty `services` finds nothing.
 */
export function findNotOfferedServices(block: string, claims: readonly PolicyClaim[], services: readonly NotOfferedService[]): NotOfferedMention[] {
  if (services.length === 0) return [];
  const { tokens, stated, shown } = readBlock(block, claims);
  const out: NotOfferedMention[] = [];
  for (const { id, phrases } of services) {
    for (const phrase of phrases) {
      const form = tokenize(normalize(phrase));
      const n = form.length;
      for (let i = 0; n > 0 && i + n <= tokens.length; i++) {
        if (!form.every((t, k) => !stated[i + k] && (k === 0 || !tokens[i + k].sentenceStart) && sameToken(t, tokens[i + k]))) continue;
        const [start, end] = [tokens[i].start, tokens[i + n - 1].end];
        out.push({ id, match: shown.slice(start, end), context: shown.slice(Math.max(0, start - 60), end + 60).trim() });
        break;
      }
    }
  }
  return out;
}

/**
 * First and last token index of the first anchor of `claim` in the same clause as a value that is
 * not `allowed`, both outside stated claims (see the header, 3).
 */
function firstForeignNumber({ tokens, stated, clause }: ReadBlock, claim: PolicyClaim, allowed: (j: number) => boolean): [number, number] | undefined {
  for (let j = 0; j < tokens.length; j++) {
    if (!tokens[j].value || stated[j] || allowed(j)) continue;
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
