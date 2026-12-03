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
// Dependency on PR #4 (ph/bg-chinh-sach): that PR adds POLICY_ALLOWED_SENTENCES and
// normalizeSentence to tests/helpers/fabricated-content.mjs (list in
// tests/fixtures/policy-allowed-sentences.txt). Until it merges the module exports neither, the
// allowlist is empty and the gate is stricter: even a confirmed fact such as "Bảo hành 1 năm." in
// a published post fails. Once it merges, the allowlist applies with no change here.
//
// Pure: the caller passes the matcher module (load-posts.ts imports it at build time, tests import
// it directly) and may pass `allowedSentences` to check the exemption rule.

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
  /** The sentence unit (or line) it was found in. */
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

const PLACEHOLDER = /\[\s*c(?:ầ|â|a)n\s*x(?:á|a)c\s*nh(?:ậ|â|a)n[^\]\n]*\]?/giu;

/** Comparison form used when the shared module has no normalizeSentence (before PR #4). */
const fallbackNormalize = (s: string) =>
  s.normalize('NFC').replace(/\s+/g, ' ').trim().replace(/[\s.!?…,;:]+$/u, '').toLowerCase();

/** Markdown line → plain text pieces: block markers, emphasis, links and table pipes removed. */
function plainPieces(line: string): string[] {
  let text = line;
  for (let prev = ''; prev !== text; ) {
    prev = text;
    text = text.replace(/^\s*(?:#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/u, '');
  }
  text = text
    .replace(/!\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1')
    .replace(/[*`]+/gu, '')
    .replace(/(^|\s)_{1,2}|_{1,2}(?=\s|$|[.!?,;:])/gu, '$1');
  return text.split('|').map((cell) => cell.trim()).filter((cell) => cell && !/^:?-{2,}:?$/u.test(cell));
}

/** Sentence units of a text: one per line piece, split after . ! ? … followed by whitespace. */
export function sentenceUnits(markdown: string): string[] {
  return markdown
    .normalize('NFC')
    .split('\n')
    .flatMap(plainPieces)
    .flatMap((piece) => piece.split(/(?<=[.!?…])\s+/u))
    .map((unit) => unit.trim())
    .filter(Boolean);
}

export function checkPostContent(
  input: GateInput,
  matcher: SharedMatcher,
  { allowedSentences = matcher.POLICY_ALLOWED_SENTENCES ?? [] }: { allowedSentences?: readonly string[] } = {},
): GateIssue[] {
  const { file } = input;
  const normalize = matcher.normalizeSentence ?? fallbackNormalize;
  const approved = new Set(allowedSentences.map(normalize));
  const raw = [...input.frontmatter, input.body].join('\n').normalize('NFC');
  const issues: GateIssue[] = [];

  for (const line of raw.split('\n')) {
    for (const [match] of line.matchAll(PLACEHOLDER)) issues.push({ file, rule: 'placeholder', match, text: line.trim() });
  }

  const units = sentenceUnits(raw).filter((unit) => !approved.has(normalize(unit)));
  for (const unit of units) {
    for (const match of matcher.findFabricated(unit)) issues.push({ file, rule: 'fabricated', match, text: unit });
    for (const { topic, pattern } of BLOG_POLICY_TOPICS) {
      const m = unit.match(pattern);
      if (m) issues.push({ file, rule: `policy:${topic}`, match: m[0], text: unit });
    }
  }
  return issues;
}

/** One line per issue: `<file>: <rule> "<match>" in: <sentence>`. */
export function formatGateIssues(issues: GateIssue[]): string[] {
  return issues.map((i) => `${i.file}: ${i.rule} "${i.match}" in: ${i.text}`);
}
