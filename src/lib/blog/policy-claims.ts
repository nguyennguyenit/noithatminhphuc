// Policy and price claims of a blog post, compared with the shop's confirmed claims
// (src/data/shop-policy.json, read through confirmedClaimTexts() and policyPageTitles()). Pure: the
// caller passes the claim sentences, page titles and other wordings of a claim, so tests can use the
// real data or their own.
//
// The content gate (content-gate.ts) calls rules 2-4 only on the text that speaks for the shop (a
// sentence naming it and what follows in its block, the list under it, the section of a heading
// naming it). Everything else in a post is trade knowledge (market prices, another seller's
// warranty, the reader's own opening hours) and is not compared with the shop's policy, bare terms
// excepted (see the end of 3).
//
// Text is read as tokens: words (runs of letters and digits, compared lower case) and values read by
// src/lib/shop-policy/claim-values.ts and number-tokens.ts (a period in hours, days, weeks, months or
// years, a clock time or an open-close range in any notation, a percentage, a sum of money, a
// distance; digits, grouped digits or words: "48h", "500.000₫", "50 phần trăm", "ba ngày", "1tr",
// "5km"). Two values are equal when they are the same amount or the same hours, so a claim may be
// written with its value in another notation. A number of any other unit (120 cm, inox 304, 4 ghế)
// is not a value and never compared.
//
// 1. Stated claims. A claim's tokens found from a sentence start to a sentence end (or one of its
//    other wordings) are the claim as the data states it and are left out of rules 2-4 and 5,
//    unless a "?" ends that sentence.
// 2. What the shop says it does not have. A claim written with a negation (`noShowroom`, the
//    second part of `onePrice`) yields the word runs after that negation ("có showroom", "giá
//    sỉ"). A post may use them in its own words as long as a negation ("không", "chưa", "chẳng")
//    stands within the three words before them in the same clause: "Shop chưa có showroom, khách
//    ghé xưởng xem hàng." passes, "Shop có showroom ở Hà Nội." is blocked (`policy-claim`, with the
//    claim). A claim with no value that limits itself with "chỉ" ("Chỉ đơn lớn hoặc đơn đặt riêng
//    mới cần đặt cọc.") is also blocked when a post widens it: an anchor of the claim and a word of
//    "mọi", "mỗi", "đều", "luôn", "cũng", "tất cả", "toàn bộ" in one clause with no negation
//    ("Mọi đơn đều cần đặt cọc." is blocked, "Đơn nhỏ không cần đặt cọc." passes).
//    "không chỉ" / "không những" deny nothing ("không chỉ có showroom mà còn ..."), and a
//    question affirms nothing ("Shop có showroom không?" passes: an FAQ may ask it). Every other
//    claim may be mentioned in free wording ("... tư vấn rồi ship hàng toàn quốc."); its numbers
//    are checked by 3 and 4.
// 3. Numbers the data does not write. A value outside stated claims that no claim writes (same
//    amount; same hours; a lone hour equal to an opening or closing hour of the data) is blocked
//    when an anchor of a claim stands in the same clause (no ". ! ? …", "," or ";" between them),
//    reported with that claim. Anchors, derived from the data:
//    - for a claim with a value: every two consecutive words of the run next to the value ("bảo
//      hành", "đổi mới", "mở cửa"), the word itself for a one-word run;
//    - for a claim without a value: the last two words of each part and its last word ("đặt cọc",
//      "cọc": "Tiền cọc 30%."), and each word in its brackets;
//    - for each policy page title: its last two words ("giao hàng"), reported with the title;
//    - a one-word anchor only when no other claim sentence has the word ("đơn", "nhận" are not).
//    Bare terms (`findBareTerms`, read in any text of a post): a sentence with no subject that
//    OPENS with a two-word anchor and gives such a number in that clause ("Đặt cọc 30%.", "Bảo
//    hành 2 năm.") reads as the shop's terms on the shop's site. A sentence with a subject is
//    trade knowledge ("Nhiều xưởng bảo hành 2 năm."), and so is a question.
// 4. Service sentences. A sentence (outside stated claims) holding a shop service word ("giao",
//    "ship", "vận chuyển", "cước", "đổi", "trả", "hoàn", "bảo hành", "cọc", "thanh toán", "giảm",
//    "giá", "phí", "ưu đãi", "khuyến mãi") may give no value but one a claim writes, compared
//    strictly: the same amount or the same open-close hours, never a lone hour. The claim must be
//    on the topic of the value's clause: it holds one of the clause's service words, or has no
//    service word itself (the hours), or the clause has none. The period of `exchange7Days`
//    passes "Đổi trả trong … nếu lỗi sản xuất" ("đổi" is the claim's word) and the period of
//    `warranty` passes ", sửa chữa trong …" (a clause with no service word), while the exchange
//    period as a warranty, a refund or a delivery time ("Bảo hành …", "Hoàn tiền trong …", "Giao
//    hàng trong …"), "Đổi trả trong 30 ngày." and "Giao trong 24 giờ." are blocked
//    (`policy-number`, with the service word). The service word list is written by hand: the data
//    names what the shop promises, not the words a writer uses for what it does not.
// 5. Services the shop does not offer. The caller passes a list of `{ id, phrases }` (the optional
//    `notOffered` of src/data/shop-policy.json; empty when the data has none). A phrase found in a
//    block outside stated claims, its words in one sentence, is blocked (`policy-not-offered`).
// Prices (3 and 4): a sum equal to a catalog price the caller passes is no foreign value when the
// word "giá" stands in its clause and the sentence has no word of a delivery, an installation, a
// deposit or a fee. No other word makes a sum pass: "tham khảo" or "thị trường" next to a price or
// a fee does not exempt it (a market price belongs in text that does not speak for the shop).
// Not covered, known holes pinned in tests/blog-gate-shop-voice-regressions.test.mjs (no more
// per-wording patches, decision of Trà on PR #83): a policy sentence with no number and no negated
// claim that this file's rules do not read ("Đổi trả dễ dàng."), a widening of the limited deposit
// claim written with a negation inside it or split by a comma ("Minh Phúc yêu cầu mọi đơn không
// phân biệt lớn nhỏ đều phải đặt cọc.", "Minh Phúc yêu cầu mọi đơn, kể cả đơn nhỏ, phải đặt cọc."),
// a negation of what the shop does offer ("Shop không ship toàn quốc."), and a phrase cut between
// two blocks. The plain widening "Mọi đơn đều cần đặt cọc." IS blocked (rule 2).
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

/** Words that deny what follows them. */
const NEGATIONS = new Set(['không', 'chưa', 'chẳng']);
/** How many words back a negation still denies a word run. */
const NEGATION_REACH = 3;

/** The word that makes a claim a limit: "Chỉ đơn lớn ... mới cần đặt cọc." */
const RESTRICTOR = 'chỉ';
/** Words that widen a limited claim to everything ("Mọi đơn đều cần đặt cọc."). */
const UNIVERSALS: readonly string[][] = ['mọi', 'mỗi', 'đều', 'luôn', 'cũng', 'tất cả', 'toàn bộ'].map((w) => w.split(' '));

/** Words after a negation that turn it into "not only": "không chỉ có showroom mà còn ..." affirms. */
const NOT_ONLY = new Set(['chỉ', 'những']);

/** Whether a negation stands in the words `[from, to]` or within NEGATION_REACH words before `from`, in the same clause and sentence. */
function negatedAt(tokens: readonly Token[], from: number, to: number): boolean {
  const denies = (i: number) => tokens[i].word !== undefined && NEGATIONS.has(tokens[i].word!) && !NOT_ONLY.has(tokens[i + 1]?.word ?? '');
  for (let i = from; i <= to; i++) if (denies(i)) return true;
  for (let i = from, back = 0; back < NEGATION_REACH && i > 0 && !tokens[i].clauseStart && !tokens[i].sentenceStart; back++) {
    i--;
    if (denies(i)) return true;
  }
  return false;
}

export interface PolicyClaim {
  /** The claim sentence, or the title of a policy page for a topic that only has anchors. */
  text: string;
  /** Empty for a topic: a title is never stated, it only names what the page's claims are about. */
  tokens: Token[];
  /** Tokens of each other sentence that states the claim, as the caller gave them. */
  wordings: Token[][];
  /** Word runs the claim denies ("có showroom"): a post may write them only with a negation (see the header, 2). */
  denied: string[][];
  /** Word runs that put a number in the same clause on this claim's topic (see the header, 3). */
  anchors: string[][];
  /** The claim limits what it states with "chỉ" ("Chỉ đơn lớn ... mới cần đặt cọc.") and has no value: a post may not widen it with "mọi", "đều" ... (see the header, 2). */
  restricted: boolean;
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

/** A claim sentence with the denied word runs and the anchors derived from it. */
export function compileClaim(text: string): PolicyClaim {
  const normal = normalize(text);
  const tokens = tokenize(normal);
  const denied = new Map<string, string[]>();
  const anchors = new Map<string, string[]>();
  const anchor = (words: string[]) => {
    if (words.length > 0) anchors.set(words.join(' '), words);
  };
  // Denied: each run of two or more words between a negation and the end of its clause ("không có
  // giá sỉ" -> "có giá sỉ", "giá sỉ").
  tokens.forEach((t, i) => {
    if (t.word === undefined || !NEGATIONS.has(t.word)) return;
    let end = i;
    while (end + 1 < tokens.length && tokens[end + 1].word !== undefined && !tokens[end + 1].clauseStart && !tokens[end + 1].sentenceStart) end++;
    for (let from = i + 1; from < end; from++) {
      const words = tokens.slice(from, end + 1).map((w) => w.word!);
      denied.set(words.join(' '), words);
    }
  });
  const valueAt = tokens.flatMap((t, i) => (t.value ? [i] : []));
  if (valueAt.length === 0) {
    const clauses: string[][] = [[]];
    for (const t of tokens) {
      if (t.clauseStart) clauses.push([]);
      clauses.at(-1)!.push(t.word!);
    }
    for (const words of clauses) {
      anchor(words.slice(-2));
      anchor(words.slice(-1));
    }
    for (const m of normal.matchAll(/\(([^)]*)\)/gu)) for (const w of m[1].match(WORD) ?? []) anchor([w]);
  } else {
    for (const i of valueAt) {
      const before = tokens[i].clauseStart ? [] : wordRun(tokens, i - 1, -1);
      const after = tokens[i + 1]?.clauseStart ? [] : wordRun(tokens, i + 1, 1);
      // Every two consecutive words of the runs (the word itself for a one-word run).
      for (const run of [before, after]) for (let k = 0; k < Math.max(1, run.length - 1); k++) anchor(run.slice(k, k + 2));
    }
  }
  const restricted = valueAt.length === 0 && tokens.some((t) => t.word === RESTRICTOR);
  return { text, tokens, wordings: [], denied: [...denied.values()], anchors: [...anchors.values()], restricted };
}

/** The title of a policy page as a topic: its last two words are an anchor; it has no mention and is never stated. */
export function compileTopic(title: string): PolicyClaim {
  const words = normalize(title).match(WORD) ?? [];
  return { text: title, tokens: [], wordings: [], denied: [], anchors: words.length > 0 ? [words.slice(-2)] : [], restricted: false };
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

/** In one block of text: what a claim denies written without a negation, and numbers next to a claim's anchor that the data does not write (see the header, 2 and 3); `prices` are the catalog's prices in đồng. */
export function findClaimMentions(block: string, claims: readonly PolicyClaim[], prices: readonly number[] = []): ClaimMention[] {
  const read = readBlock(block, claims);
  const allowed = (j: number) => inData(read.tokens[j].value!, read.data) || isCatalogPrice(read, j, prices);
  const out: ClaimMention[] = [];
  for (const claim of claims) {
    const hit = firstAffirmedDenial(read, claim) ?? firstWidenedLimit(read, claim) ?? firstForeignNumber(read, claim, allowed);
    if (!hit) continue;
    const [start, end] = [read.tokens[hit[0]].start, read.tokens[hit[1]].end];
    out.push({ claim: claim.text, match: read.shown.slice(start, end), context: read.shown.slice(Math.max(0, start - 60), end + 60).trim() });
  }
  return out;
}

/**
 * Bare terms in one block (see the header, 3): for each claim, the first two-word anchor that opens
 * a sentence, outside stated claims and questions, with a number in its clause that the data does
 * not write. `match` is the anchor as written, up to the number when the claim writes one of its own
 * ("Bảo hành 2 năm" against the data's period; "Đặt cọc" for a claim that gives no number at all).
 */
export function findBareTerms(block: string, claims: readonly PolicyClaim[], prices: readonly number[] = []): ClaimMention[] {
  const read = readBlock(block, claims);
  const { tokens, stated, clause, sentence, shown } = read;
  const foreign = (j: number) => tokens[j].value !== undefined && !stated[j] && !inData(tokens[j].value!, read.data) && !isCatalogPrice(read, j, prices);
  /** The first foreign number of the clause of token `i`; -1 when it has none. */
  const numberOf = (i: number) => tokens.findIndex((_, j) => clause[j] === clause[i] && foreign(j));
  const out: ClaimMention[] = [];
  const seen = new Set<number>();
  for (const claim of claims) {
    const at = tokens.findIndex((t, i) => t.sentenceStart
      && claim.anchors.some((words) => words.length > 1 && words.every((w, k) => !stated[i + k] && tokens[i + k]?.word === w && clause[i + k] === clause[i]))
      && numberOf(i) >= 0
      && !QUESTION_MARK.test(shown.slice(tokens[sentence.lastIndexOf(sentence[i])].end)));
    // One line per sentence: the first claim that has the term (a claim before the title of its policy page).
    if (at < 0 || seen.has(at)) continue;
    seen.add(at);
    const last = claim.tokens.some((t) => t.value) ? Math.max(at + 1, numberOf(at)) : at + 1;
    const [start, end] = [tokens[at].start, tokens[last].end];
    out.push({ claim: claim.text, match: shown.slice(start, end), context: shown.slice(Math.max(0, start - 60), end + 60).trim() });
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
    if (isCatalogPrice(read, j, prices)) return;
    // The service words of the value's clause.
    const scope = hits.filter((h) => clause[h.at] === clause[j]).map((h) => h.words);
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
 * Whether `claim` gives `value` to a clause whose service words are `scope` (see the header, 4):
 * the claim writes the same value, and it has no service word itself (hours), or the clause has
 * none, or the claim holds one of the clause's service words.
 */
function claimGives(claim: PolicyClaim, value: Value, scope: readonly string[][]): boolean {
  if (!claim.tokens.some((t) => t.value && sameValue(t.value, value))) return false;
  const forms = claimForms(claim);
  if (scope.length === 0 || !SERVICE_WORDS.some((w) => inForms(forms, w))) return true;
  return scope.some((w) => inForms(forms, w));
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
 * sentence (see the header, 5): the first of each phrase, in the order `services` lists them. An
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

/** First and last token index of the first word run `claim` denies that stands in the block with no negation, outside stated claims and questions (see the header, 2). */
function firstAffirmedDenial(read: ReadBlock, claim: PolicyClaim): [number, number] | undefined {
  const { tokens, stated, sentence, shown } = read;
  for (const words of claim.denied) {
    const n = words.length;
    for (let i = 0; i + n <= tokens.length; i++) {
      const found = words.every((w, k) => !stated[i + k] && tokens[i + k].word === w && (k === 0 || !tokens[i + k].sentenceStart));
      if (!found || negatedAt(tokens, i, i + n - 1)) continue;
      // A question affirms nothing: "Shop có showroom không?".
      if (QUESTION_MARK.test(shown.slice(tokens[sentence.lastIndexOf(sentence[i])].end))) continue;
      return [i, i + n - 1];
    }
  }
  return undefined;
}

/**
 * First and last token index of an anchor of a limited claim (`restricted`) that stands in one clause
 * with a word that widens it ("mọi", "đều", "luôn", "cũng", "tất cả", "toàn bộ"), outside stated
 * claims, questions and negations: "Mọi đơn đều cần đặt cọc." against "Chỉ đơn lớn ... mới cần đặt cọc."
 * (see the header, 2).
 */
function firstWidenedLimit(read: ReadBlock, claim: PolicyClaim): [number, number] | undefined {
  if (!claim.restricted) return undefined;
  const { tokens, stated, clause, sentence, shown } = read;
  for (const words of claim.anchors) {
    const n = words.length;
    for (let i = 0; i + n <= tokens.length; i++) {
      if (!words.every((w, k) => !stated[i + k] && tokens[i + k].word === w && clause[i + k] === clause[i])) continue;
      // The widening words of the anchor's clause; a negation before the first of them or anywhere up to the anchor denies all ("Không phải mọi đơn đều cần đặt cọc.").
      const widening: [number, number][] = [];
      for (const universal of UNIVERSALS) {
        for (let u = 0; u + universal.length <= tokens.length; u++) {
          if (clause[u] === clause[i] && universal.every((w, k) => !stated[u + k] && tokens[u + k].word === w)) widening.push([u, u + universal.length - 1]);
        }
      }
      if (widening.length === 0) continue;
      const first = Math.min(...widening.map(([u]) => u));
      const last = Math.max(...widening.map(([, u]) => u));
      if (negatedAt(tokens, Math.min(first, i), Math.max(last, i + n - 1))) continue;
      if (QUESTION_MARK.test(shown.slice(tokens[sentence.lastIndexOf(sentence[i])].end))) continue;
      return [Math.min(first, i), Math.max(last, i + n - 1)];
    }
  }
  return undefined;
}
