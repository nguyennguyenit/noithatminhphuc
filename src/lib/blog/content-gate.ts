// Content gate for published blog posts (drafts skip it, src/lib/blog/select-posts.ts). A post
// fails the build when its body or frontmatter text contains:
// - a "[CẦN XÁC NHẬN ...]" placeholder (any case or spacing);
// - a claim the shared matcher rejects: `findFabricated` of tests/helpers/fabricated-content.mjs
//   (the same module the page tests use, never a fork of it);
// - a policy topic the shared matcher does not cover (BLOG_POLICY_TOPICS: COD, đặt cọc, kiểm hàng,
//   đổi trả, bảo hành, showroom, giao lắp).
// Exemptions come only from the shared module's allowlist: a sentence unit equal (after
// `normalizeSentence`) to a sentence of `POLICY_ALLOWED_SENTENCES` is left out before matching,
// as findFabricated itself does. Nothing smaller than a whole unit is exempted, so "Không bảo hành
// 1 năm." stays a violation when "Bảo hành 1 năm." is allowed.
//
// Text is normalized before anything is split or matched (`normalizePostText`): HTML character
// references decoded (html-entities.ts), Unicode NFC, invisible format characters (soft hyphen,
// zero-width space/joiners, word joiner, BOM) removed, every other whitespace (tab, NBSP, thin and
// other Unicode spaces) made one ASCII space. A line break inside a paragraph is a space too
// (Markdown renders it so), so "Đặt\ncọc 30%." is the one sentence "Đặt cọc 30%.". Only Markdown
// block boundaries (blank line, heading, list item, blockquote start, table row, thematic break)
// end a block; units are the sentences of each block, split after . ! ? … followed by a space.
// Placeholders are matched on the whole text with every line break collapsed, so no boundary hides
// one. A topic or claim cut across units ("Đặt\n\ncọc", "- Đặt\n- cọc") is caught by matching the
// non-exempt units joined with a space as well.
//
// Dependency on PR #4 (ph/bg-chinh-sach): that PR adds POLICY_ALLOWED_SENTENCES and
// normalizeSentence to tests/helpers/fabricated-content.mjs (list in
// tests/fixtures/policy-allowed-sentences.txt). Until it merges the module exports neither, the
// allowlist is empty and the gate is stricter: even a confirmed fact such as "Bảo hành 1 năm." in
// a published post fails. Once it merges, the allowlist applies with no change here. Units reach
// the shared module already normalized (one line, NFC, entities decoded), so its own line handling
// does not matter.
//
// Pure: the caller passes the matcher module (load-posts.ts imports it at build time, tests import
// it directly) and may pass `allowedSentences` to check the exemption rule.
import { decodeHtmlEntities } from './html-entities.ts';

/** The parts of tests/helpers/fabricated-content.mjs the gate reads (the last two from PR #4 on). */
export interface SharedMatcher {
  findFabricated(text: string): string[];
  POLICY_ALLOWED_SENTENCES?: readonly string[];
  normalizeSentence?: (sentence: string) => string;
}

export interface GateInput {
  /** Project-relative path, for the error message. */
  file: string;
  /** Raw Markdown body. */
  body: string;
  /** Frontmatter strings readers see (title, seoTitle, description, FAQ). */
  frontmatter: string[];
}

export interface GateIssue {
  file: string;
  rule: 'placeholder' | 'fabricated' | `policy:${string}`;
  /** The matched text. */
  match: string;
  /** The sentence unit it was found in, or the text around a match that spans units. */
  text: string;
}

/** Policy topics a blog post may only state through an allowlisted sentence. */
export const BLOG_POLICY_TOPICS: { topic: string; pattern: RegExp }[] = [
  { topic: 'cod', pattern: /\bCOD\b|thanh toán khi nhận/iu },
  { topic: 'dat-coc', pattern: /đặt cọc|tiền cọc/iu },
  { topic: 'kiem-hang', pattern: /kiểm hàng|kiểm tra hàng|đồng kiểm/iu },
  { topic: 'doi-tra', pattern: /đổi trả|đổi mới|trả hàng|hoàn tiền/iu },
  { topic: 'bao-hanh', pattern: /bảo hành/iu },
  { topic: 'showroom', pattern: /showroom|phòng trưng bày/iu },
  { topic: 'giao-lap', pattern: /giao\s*(?:&|và|,|-)?\s*lắp|lắp(?:\s*đặt)?\s*(?:tại|tận)\s*(?:chỗ|nơi|nhà|quán)/iu },
];

const PLACEHOLDER = /\[\s*c(?:ầ|â|a)n\s*x(?:á|a)c\s*nh(?:ậ|â|a)n[^\]]{0,200}\]?/giu;

/** Comparison form used when the shared module has no normalizeSentence (before PR #4). */
const fallbackNormalize = (s: string) =>
  s.normalize('NFC').replace(/\s+/g, ' ').trim().replace(/[\s.!?…,;:]+$/u, '').toLowerCase();

/**
 * Text as the reader sees its characters: HTML references decoded, NFC, invisible format
 * characters removed, line breaks kept as "\n" and every other whitespace run one ASCII space.
 */
export function normalizePostText(text: string): string {
  return decodeHtmlEntities(text)
    .normalize('NFC')
    .replace(/[\u00AD\u180E\u200B-\u200D\u2060\uFEFF]/gu, '')
    .replace(/\r\n?|[\u2028\u2029]/gu, '\n')
    .replace(/[^\S\n]+/gu, ' ');
}

/** A line that opens a new block (heading, list item, table row; blockquotes are handled apart). */
const BLOCK_START = /^(?:#{1,6}(?: |$)|[-*+] |\d{1,9}[.)] |\|)/u;
/** A line that only separates blocks: thematic break or setext underline. */
const BLOCK_BREAK = /^(?:([-*_])(?: ?\1){2,}|=+) ?$/u;

/**
 * Markdown blocks of normalized text, each on one line: paragraph lines (and lazy continuation
 * lines of a list item or blockquote) joined with a space; a heading or table row is a block alone.
 */
function markdownBlocks(text: string): string[] {
  const blocks: string[] = [];
  let lines: string[] = [];
  let inQuote = false;
  const close = () => {
    if (lines.length > 0) blocks.push(lines.join(' '));
    lines = [];
  };
  for (const raw of text.split('\n')) {
    let line = raw.trim();
    let quoted = false;
    while (line.startsWith('>')) {
      line = line.slice(1).trimStart();
      quoted = true;
    }
    if (!line || BLOCK_BREAK.test(line)) {
      close();
      continue;
    }
    // Paragraph continuation, or a lazy continuation line of a list item or blockquote.
    const continues = lines.length > 0 && !BLOCK_START.test(line) && (!quoted || inQuote);
    if (!continues) {
      close();
      inQuote = quoted;
    }
    lines.push(line);
    if (/^(?:#{1,6}(?: |$)|\|)/u.test(line)) close();
  }
  close();
  return blocks;
}

/** One block → plain text pieces: block markers, emphasis, links and table pipes removed. */
function plainPieces(block: string): string[] {
  let text = block;
  for (let prev = ''; prev !== text; ) {
    prev = text;
    text = text.replace(/^\s*(?:#{1,6}(?:\s+|$)|>\s?|[-*+]\s+|\d+[.)]\s+)/u, '');
  }
  text = text
    .replace(/!\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .replace(/[*`]+/gu, '')
    .replace(/(^|\s)_{1,2}|_{1,2}(?=\s|$|[.!?,;:])/gu, '$1')
    .replace(/ {2,}/gu, ' ');
  return text.split('|').map((cell) => cell.trim()).filter((cell) => cell && !/^:?-{2,}:?$/u.test(cell));
}

/** Sentence units of Markdown text: normalized, per block, split after . ! ? … followed by a space. */
export function sentenceUnits(markdown: string): string[] {
  return markdownBlocks(normalizePostText(markdown))
    .flatMap(plainPieces)
    .flatMap((piece) => piece.split(/(?<=[.!?…]) /u))
    .map((unit) => unit.trim())
    .filter(Boolean);
}

/** Up to 60 characters of `text` on each side of [start, end), for an error message (an exempt unit shows as "…"). */
const around = (text: string, start: number, end: number) =>
  text.slice(Math.max(0, start - 60), end + 60).replaceAll('\u0001', '…').trim();

export function checkPostContent(
  input: GateInput,
  matcher: SharedMatcher,
  { allowedSentences = matcher.POLICY_ALLOWED_SENTENCES ?? [] }: { allowedSentences?: readonly string[] } = {},
): GateIssue[] {
  const { file } = input;
  const normalize = matcher.normalizeSentence ?? fallbackNormalize;
  const approved = new Set(allowedSentences.map((s) => normalize(normalizePostText(s).replace(/\s+/gu, ' ').trim())));
  // Each frontmatter field is a block of its own.
  const raw = [...input.frontmatter, input.body].join('\n\n');
  const issues: GateIssue[] = [];

  // Placeholders: on the whole text, line breaks and emphasis markers gone.
  const flat = normalizePostText(raw).replace(/\s+/gu, ' ').replace(/[*_`~]+/gu, '');
  for (const m of flat.matchAll(PLACEHOLDER)) {
    issues.push({ file, rule: 'placeholder', match: m[0], text: around(flat, m.index, m.index + m[0].length) });
  }

  // Policy topics and claims: per non-exempt unit, then across units (an exempt unit separates).
  let joined = '';
  const spans: [number, number][] = [];
  const unitMatches = new Set<string>();
  for (const unit of sentenceUnits(raw)) {
    if (approved.has(normalize(unit))) {
      joined += ' \u0001 ';
      continue;
    }
    if (joined && !joined.endsWith(' ')) joined += ' ';
    spans.push([joined.length, joined.length + unit.length]);
    joined += unit;
    for (const match of matcher.findFabricated(unit)) {
      unitMatches.add(match);
      issues.push({ file, rule: 'fabricated', match, text: unit });
    }
    for (const { topic, pattern } of BLOG_POLICY_TOPICS) {
      const m = unit.match(pattern);
      if (m) issues.push({ file, rule: `policy:${topic}`, match: m[0], text: unit });
    }
  }
  const inOneUnit = (start: number, end: number) => spans.some(([s, e]) => start >= s && end <= e);
  for (const match of matcher.findFabricated(joined)) {
    if (unitMatches.has(match)) continue;
    const start = joined.indexOf(match);
    issues.push({ file, rule: 'fabricated', match, text: around(joined, start, start + match.length) });
  }
  for (const { topic, pattern } of BLOG_POLICY_TOPICS) {
    for (const m of joined.matchAll(new RegExp(pattern.source, 'giu'))) {
      if (inOneUnit(m.index, m.index + m[0].length)) continue;
      issues.push({ file, rule: `policy:${topic}`, match: m[0], text: around(joined, m.index, m.index + m[0].length) });
    }
  }
  return issues;
}

/** One line per issue: `<file>: <rule> "<match>" in: <sentence>`. */
export function formatGateIssues(issues: GateIssue[]): string[] {
  return issues.map((i) => `${i.file}: ${i.rule} "${i.match}" in: ${i.text}`);
}
