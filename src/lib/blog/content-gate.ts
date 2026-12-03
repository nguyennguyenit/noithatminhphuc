// Content gate for published blog posts (drafts skip it, src/lib/blog/select-posts.ts). It checks
// the text a reader is shown: the post body as RENDERED HTML (the glob loader's
// `entry.rendered.html`, made by Astro's own Markdown pipeline with the site's config) and the
// frontmatter strings the pages print (title, seoTitle, description, FAQ q/a); for placeholders
// also the Markdown file as written (see 4). A post fails the build when that text contains:
// - a "[CẦN XÁC NHẬN ...]" placeholder (any case, spacing or block cut, accents or not);
// - a claim the shared matcher rejects: `findFabricated` of tests/helpers/fabricated-content.mjs
//   (the same module the page tests use, never a fork of it);
// - a policy topic the shared matcher does not cover (BLOG_POLICY_TOPICS: COD, đặt cọc, kiểm hàng,
//   đổi trả, bảo hành, showroom, giao lắp, giá sỉ).
// Exemptions come only from the shared module's allowlist: a sentence unit equal (after
// `normalizeSentence`) to a sentence of `POLICY_ALLOWED_SENTENCES` is left out before matching.
// Nothing smaller than a whole unit is exempted, so "Không bảo hành 1 năm." stays a violation when
// "Bảo hành 1 năm." is allowed.
//
// One mechanism, in this order:
// 1. Blocks. The HTML is parsed by node-html-parser, which decodes every HTML5 character
//    reference (its `entities` dependency; an unknown name such as `&constructor;` stays literal
//    text). Each block element (p, li, h1–h6, td, th, blockquote, pre, …) is one block of the text
//    directly inside it; a nested block (`li > p`) is a block of its own, never counted twice.
//    Inline elements (em, strong, span, a, code, …) are transparent: `show<span>room</span>` is
//    "showroom". `<br>` is a space. script/style/noscript/template content, comments and attribute
//    text (img alt, title) are not read. A frontmatter string is one block of plain text: the pages
//    print it escaped, so an entity in it is shown as written and is not decoded.
// 2. Normalization, in two forms matched alike: invisible characters (Unicode Cf and
//    Default_Ignorable_Code_Point: soft hyphen, zero-width space/joiners, LRM/RLM, word joiner,
//    combining grapheme joiner, BOM, …) removed — "show\u200Eroom" is "showroom" — or made a
//    space — "Đặt\u200Bcọc" is "Đặt cọc". Then NFC and every whitespace run (line breaks,
//    U+2028/U+2029, NBSP, Unicode spaces) one space.
// 3. Units: a block is split into sentences after . ! ? … followed by a space. Placeholders are
//    matched on the whole block; claims and topics on each unit, claims then on the non-exempt
//    units of the post joined with a space. Topics across units: the non-exempt units joined with
//    NO separator and `despace`d (see 4), searched for each topic's keywords also despaced
//    ("đặtcọc", "showroom", "giásỉ", …), so a keyword cut between paragraphs, list items or table
//    cells ("Đặt" / "cọc"), or by punctuation, is found. An exempt unit is left out WHOLE before
//    the join, never cut out of the joined text as a substring: "Không bảo hành 1 năm." stays
//    "khôngbảohành1năm", not "không". Issues found in both forms are reported once.
// 4. Placeholders across blocks, whole post: the text of every frontmatter string and block joined
//    with NO separator, then `despace` (invisible characters removed, NFC, lowercase, every
//    whitespace, punctuation and symbol character removed) and searched for "cầnxácnhận" or
//    "canxacnhan" (and the mixed accents the block pattern accepts). A placeholder cut between
//    paragraphs, list items or table cells, even mid-word ("[CẦN XÁ" / "C NHẬN: phí]"), is found.
//    The same search runs on the raw Markdown source (`source`, YAML frontmatter removed), which
//    also covers comments and attribute text. Consequence: plain prose "cần xác nhận" fails too.
// Anything that still throws is reported as a `gate-error` issue for the file, not a crash.
//
// Dependency on PR #4 (ph/bg-chinh-sach): that PR adds POLICY_ALLOWED_SENTENCES and
// normalizeSentence to tests/helpers/fabricated-content.mjs (list in
// tests/fixtures/policy-allowed-sentences.txt). Until it merges the module exports neither, the
// allowlist is empty and the gate is stricter: even a confirmed fact such as "Bảo hành 1 năm." in
// a published post fails. Once it merges, the allowlist applies with no change here.
//
// Not adversarial-proof: posts are written by our own bots and this is a safety layer. Lookalike
// letters (Cyrillic "о" in "showrооm"), claims and topics in attributes or images, and anything
// the shared matcher does not know pass.
//
// Pure: the caller passes the matcher module (load-posts.ts imports it at build time, tests import
// it directly) and may pass `allowedSentences` to check the exemption rule.
import { HTMLElement, parse, TextNode, type Node } from 'node-html-parser';

/** The parts of tests/helpers/fabricated-content.mjs the gate reads (the last two from PR #4 on). */
export interface SharedMatcher {
  findFabricated(text: string): string[];
  POLICY_ALLOWED_SENTENCES?: readonly string[];
  normalizeSentence?: (sentence: string) => string;
}

export interface GateInput {
  /** Project-relative path, for the error message. */
  file: string;
  /** Rendered HTML of the body (`entry.rendered.html`); undefined when Astro could not render it. */
  html: string | undefined;
  /** Frontmatter strings readers see (title, seoTitle, description, FAQ), plain text. */
  frontmatter: string[];
  /** The post file as written (frontmatter included), for the placeholder search; omitted when not on disk. */
  source?: string;
}

export interface GateIssue {
  file: string;
  rule: 'placeholder' | 'fabricated' | 'gate-error' | `policy:${string}`;
  /** The matched text (the error message for `gate-error`). */
  match: string;
  /** The sentence unit it was found in, or the text around a match that spans units. */
  text: string;
}

/** Policy topics a blog post may only state through an allowlisted sentence: `pattern` per unit, `keywords` across units (despaced). */
export const BLOG_POLICY_TOPICS: { topic: string; pattern: RegExp; keywords: string[] }[] = [
  { topic: 'cod', pattern: /\bCOD\b|thanh toán khi nhận/iu, keywords: ['COD', 'thanh toán khi nhận'] },
  { topic: 'dat-coc', pattern: /đặt cọc|tiền cọc/iu, keywords: ['đặt cọc', 'tiền cọc'] },
  { topic: 'kiem-hang', pattern: /kiểm hàng|kiểm tra hàng|đồng kiểm/iu, keywords: ['kiểm hàng', 'kiểm tra hàng', 'đồng kiểm'] },
  { topic: 'doi-tra', pattern: /đổi trả|đổi mới|trả hàng|hoàn tiền/iu, keywords: ['đổi trả', 'đổi mới', 'trả hàng', 'hoàn tiền'] },
  { topic: 'bao-hanh', pattern: /bảo hành/iu, keywords: ['bảo hành'] },
  { topic: 'showroom', pattern: /showroom|phòng trưng bày/iu, keywords: ['showroom', 'phòng trưng bày'] },
  {
    topic: 'giao-lap',
    pattern: /giao\s*(?:&|và|,|-)?\s*lắp|lắp(?:\s*đặt)?\s*(?:tại|tận)\s*(?:chỗ|nơi|nhà|quán)/iu,
    keywords: ['giao lắp', 'giao và lắp', ...['lắp', 'lắp đặt'].flatMap((a) => ['tại', 'tận'].flatMap((b) => ['chỗ', 'nơi', 'nhà', 'quán'].map((c) => `${a} ${b} ${c}`)))],
  },
  { topic: 'gia-si', pattern: /giá sỉ/iu, keywords: ['giá sỉ'] },
];

const PLACEHOLDER = /\[\s*c(?:ầ|â|a)n\s*x(?:á|a)c\s*nh(?:ậ|â|a)n[^\]]{0,200}\]?/giu;
/** The placeholder words in `despace`d text: the letters of PLACEHOLDER, nothing between them. */
const PLACEHOLDER_DESPACED = /c(?:ầ|â|a)nx(?:á|a)cnh(?:ậ|â|a)n/u;
/** YAML frontmatter at the top of a Markdown file. */
const FRONTMATTER = /^\uFEFF?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

/** Elements whose text is a block of its own; every other element is inline (transparent). */
const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'caption', 'dd', 'details', 'div', 'dl', 'dt',
  'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li',
  'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th',
  'thead', 'tr', 'ul',
]);
/** Elements whose content a browser does not show as text. */
const HIDDEN_TAGS = new Set(['script', 'style', 'noscript', 'template']);

/** Characters a browser draws as nothing: format characters (Cf) and default-ignorable ones. */
const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu;

/** Text with nothing between letters: invisible characters removed, NFC, lowercase, whitespace, punctuation and symbols removed. */
export function despace(text: string): string {
  return text.replace(INVISIBLE, '').normalize('NFC').toLowerCase().replace(/[\s\p{Z}\p{P}\p{S}]/gu, '');
}

/** Each topic's keywords despaced, as one pattern for the despaced text (letters and digits only, nothing to escape). */
const TOPIC_KEYWORDS = BLOG_POLICY_TOPICS.map(({ topic, keywords }) => ({ topic, despaced: new RegExp(keywords.map(despace).join('|'), 'u') }));

/** The first placeholder in `text` once despaced, as an issue body; `where` names the text searched. */
function despacedPlaceholder(text: string, where: string): Pick<GateIssue, 'match' | 'text'> | undefined {
  const flat = despace(text);
  const m = flat.match(PLACEHOLDER_DESPACED);
  return m ? { match: m[0], text: `${where}: ${around(flat, m.index!, m.index! + m[0].length)}` } : undefined;
}

/** Comparison form used when the shared module has no normalizeSentence (before PR #4). */
const fallbackNormalize = (s: string) =>
  s.normalize('NFC').replace(/\s+/g, ' ').trim().replace(/[\s.!?…,;:]+$/u, '').toLowerCase();

/** Text of each block of rendered HTML, entities decoded by the parser, inline markup joined. */
export function htmlBlocks(html: string): string[] {
  // `pre` parsed as markup (code blocks hold spans); the hidden ones kept as raw text, then skipped.
  const root = parse(html, { blockTextElements: { script: true, noscript: true, style: true } });
  const blocks: string[] = [];
  let current = '';
  const flush = () => {
    if (current.trim()) blocks.push(current);
    current = '';
  };
  const walk = (node: Node) => {
    for (const child of node.childNodes) {
      if (child instanceof TextNode) {
        current += child.text;
      } else if (child instanceof HTMLElement) {
        const tag = child.rawTagName?.toLowerCase() ?? '';
        if (HIDDEN_TAGS.has(tag)) continue;
        if (tag === 'br') current += ' ';
        else if (BLOCK_TAGS.has(tag)) {
          flush();
          walk(child);
          flush();
        } else walk(child);
      }
    }
  };
  walk(root);
  flush();
  return blocks;
}

/** The two normalized forms of a block: invisible characters removed, and made a space. */
export function normalizedForms(text: string): [string, string] {
  const tidy = (s: string) => s.normalize('NFC').replace(/\s+/gu, ' ').trim();
  return [tidy(text.replace(INVISIBLE, '')), tidy(text.replace(INVISIBLE, ' '))];
}

/** Up to 60 characters of `text` on each side of [start, end), for an error message (an exempt unit shows as "…"). */
const around = (text: string, start: number, end: number) =>
  text.slice(Math.max(0, start - 60), end + 60).replaceAll('\u0001', '…').trim();

/** Issues of one normalized form of the post's blocks, and its non-exempt units despaced and joined with nothing between them. */
function scan(file: string, blocks: string[], matcher: SharedMatcher, isExempt: (unit: string) => boolean): { issues: GateIssue[]; leftover: string } {
  const issues: GateIssue[] = [];
  let joined = '';
  let leftover = '';
  for (const block of blocks) {
    for (const m of block.matchAll(PLACEHOLDER)) issues.push({ file, rule: 'placeholder', match: m[0], text: block });
    // Sentence units: split after . ! ? … followed by a space.
    for (const unit of block.split(/(?<=[.!?…]) /u)) {
      if (isExempt(unit)) {
        joined += ' \u0001 ';
        continue;
      }
      if (joined && !joined.endsWith(' ')) joined += ' ';
      joined += unit;
      leftover += despace(unit);
      for (const match of matcher.findFabricated(unit)) issues.push({ file, rule: 'fabricated', match, text: unit });
      for (const { topic, pattern } of BLOG_POLICY_TOPICS) {
        const m = unit.match(pattern);
        if (m) issues.push({ file, rule: `policy:${topic}`, match: m[0], text: unit });
      }
    }
  }
  // Across units: only what no single unit holds.
  const unitMatches = new Set(issues.filter((i) => i.rule === 'fabricated').map((i) => i.match));
  for (const match of matcher.findFabricated(joined)) {
    if (unitMatches.has(match)) continue;
    const start = joined.indexOf(match);
    issues.push({ file, rule: 'fabricated', match, text: around(joined, start, start + match.length) });
  }
  return { issues, leftover };
}

export function checkPostContent(
  { file, html, frontmatter, source }: GateInput,
  matcher: SharedMatcher,
  { allowedSentences = matcher.POLICY_ALLOWED_SENTENCES ?? [] }: { allowedSentences?: readonly string[] } = {},
): GateIssue[] {
  try {
    if (html === undefined) return [{ file, rule: 'gate-error', match: 'no rendered HTML', text: 'Astro could not render the post body' }];
    const normalize = matcher.normalizeSentence ?? fallbackNormalize;
    const approved = new Set(allowedSentences.map((s) => normalize(normalizedForms(s)[0])));
    const isExempt = (unit: string) => approved.has(normalize(unit));
    const texts = [...frontmatter, ...htmlBlocks(html)];
    const forms = texts.map(normalizedForms);
    const scans = [0, 1].map((f) => scan(file, forms.map((pair) => pair[f]), matcher, isExempt));
    const seen = new Set<string>();
    const issues = scans.flatMap((s) => s.issues).filter((issue) => {
      const key = [issue.rule, issue.match, issue.text].map((s) => s.replace(/\s+/gu, '')).join('\u0000');
      return !seen.has(key) && seen.add(key);
    });
    // A topic no unit of either form states: its keywords in the leftover (exempt units left out whole).
    for (const { topic, despaced } of TOPIC_KEYWORDS) {
      if (issues.some((i) => i.rule === `policy:${topic}`)) continue;
      for (const { leftover } of scans) {
        const m = leftover.match(despaced);
        if (!m) continue;
        issues.push({ file, rule: `policy:${topic}`, match: m[0], text: around(leftover, m.index!, m.index! + m[0].length) });
        break;
      }
    }
    // A placeholder no block holds whole: the post's text joined with no separator, then its source.
    if (!issues.some((i) => i.rule === 'placeholder')) {
      const hidden = despacedPlaceholder(texts.join(''), 'post text')
        ?? (source === undefined ? undefined : despacedPlaceholder(source.replace(FRONTMATTER, ''), 'Markdown source'));
      if (hidden) issues.push({ file, rule: 'placeholder', ...hidden });
    }
    return issues;
  } catch (error) {
    return [{ file, rule: 'gate-error', match: error instanceof Error ? error.message : String(error), text: 'the content gate could not read this post' }];
  }
}

/** One line per issue: `<file>: <rule> "<match>" in: <sentence>`. */
export function formatGateIssues(issues: GateIssue[]): string[] {
  return issues.map((i) => `${i.file}: ${i.rule} "${i.match}" in: ${i.text}`);
}
