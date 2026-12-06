// The build calls `checkPublishedPost` (below): placeholders and the shared `findFabricated` matcher as
// described here, and policy and price claims compared with src/data/shop-policy.json and the
// catalog's prices by policy-claims.ts instead of the BLOG_POLICY_TOPICS patterns. `checkPostContent`, the topic
// patterns, the sentence units and the allowlist described below are no longer called by the build;
// they stay until their removal.
//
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
// Nothing smaller than a whole unit is exempted, so "Không " followed by an allowed sentence stays
// a violation when that sentence is allowed.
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
//    units of the post joined with a space. Topics across units: the non-exempt units of the whole
//    post joined with ONE space (whitespace collapsed, never removed) and matched with the same
//    topic patterns, so a phrase cut between paragraphs, list items, table cells or a heading and
//    a paragraph ("Đặt" / "cọc") is found. An exempt unit is left out WHOLE before the join, never
//    cut out of the joined text as a substring: "Không " + an allowed sentence stays a violation. Topic
//    patterns are word-aware: COD only as a standalone word (not in "code", "barcode", "co dãn"
//    across a space it is never glued); the words of every phrase (đặt cọc, kiểm hàng, đổi trả,
//    giao lắp, …) may be separated by whitespace, hyphens, dashes, underscores, commas, slashes,
//    "&" or the word "và" ("Đặt-cọc", "đổi/trả", "đổi & trả", "giao và lắp"). One narrow exemption:
//    "đồng kiểm" right after the word "màu" AND followed by "tra" or "soát" is a colour, not the
//    policy ("màu đồng kiểm tra", "màu đồng, kiểm soát" pass); "đồng kiểm tra sản phẩm cùng
//    shipper" without "màu" fails. Never . ; : ! ? … brackets or quotes ("vị trí đặt. Cọc tre"
//    passes). Issues found in both forms are reported once.
// 4. Placeholders across blocks, whole post: the text of every frontmatter string and block joined
//    with NO separator, then `flattenKeepBrackets` (invisible characters removed, NFC, lowercase,
//    every whitespace, punctuation and symbol character removed EXCEPT "[" and "]") and searched
//    for "[" directly followed by "cầnxácnhận" or "canxacnhan" (and the mixed accents the block
//    pattern accepts). A placeholder cut between paragraphs, list items or table cells, even
//    mid-word ("[CẦN XÁ" / "C NHẬN: phí]"), is found. The same search runs on the raw Markdown
//    source (`source`, YAML frontmatter removed), which also covers comments and attribute text.
//    Prose "cần xác nhận" without the "[" passes, as do "[1] cần xác nhận" (the kept "]" sits
//    between) and URLs such as "](/blog/can-xac-nhan)".
// Known leftovers (accepted): a Markdown link whose TEXT starts with the words,
// "[cần xác nhận kích thước](/x)", is bracketed in the source and fails; a POLICY keyword cut
// mid-word between two blocks ("Đặt c" / "ọc", "show" / "room" as two paragraphs) is read as two
// words and passes; a phrase split by ; : brackets or quotes ("giao; lắp") passes.
// Anything that still throws is reported as a `gate-error` issue for the file, not a crash.
//
// Dependency on PR #4 (ph/bg-chinh-sach): that PR adds POLICY_ALLOWED_SENTENCES and
// normalizeSentence to tests/helpers/fabricated-content.mjs (list in
// tests/fixtures/policy-allowed-sentences.txt). Until it merges the module exports neither, the
// allowlist is empty and the gate is stricter: even a confirmed claim of src/data/shop-policy.json in
// a published post fails. Once it merges, the allowlist applies with no change here.
//
// Not adversarial-proof: posts are written by our own bots and this is a safety layer. Lookalike
// letters (Cyrillic "о" in "showrооm"), claims and topics in attributes or images, and anything
// the shared matcher does not know pass.
//
// Pure: the caller passes the matcher module (load-posts.ts imports it at build time, tests import
// it directly) and may pass `allowedSentences` to check the exemption rule.
import { HTMLElement, parse, TextNode, type Node } from 'node-html-parser';
import { confirmedClaimTexts, notOfferedServices, policyPageTitles } from '../shop-policy/shop-policy.ts';
import { otherClaimWordings } from '../shop-policy/nationwide-delivery.ts';
import { chainBlocks, type Block } from './sentence-boundary.ts';
import { compileClaims, findClaimMentions, findForeignServiceValues, findNotOfferedServices, findUnansweredPolicyQuestions, type NotOfferedService, type PolicyClaim } from './policy-claims.ts';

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
  rule: 'placeholder' | 'fabricated' | 'gate-error' | 'policy-claim' | 'policy-number' | 'policy-not-offered' | `policy:${string}`;
  /** The matched text (the error message for `gate-error`). */
  match: string;
  /** The sentence unit it was found in, or the text around a match that spans units. */
  text: string;
  /** For `policy-claim`: the claim of src/data/shop-policy.json the text mentions without stating it; for `policy-number`: the service word of the sentence; for `policy-not-offered`: the id of the service in `notOffered`. */
  claim?: string;
}

/** Between the words of a phrase: whitespace, hyphens, dashes, underscores, commas, slashes, "&" and the word "và" ("đổi/trả", "giao và lắp"); never . ; : ! ? … brackets or quotes. */
const SEP = String.raw`(?:[\s_\p{Pd},/&]|và)*`;
/** A topic pattern from phrases written with single spaces: each space becomes SEP. */
const phrases = (...alternatives: string[]) => new RegExp(alternatives.map((a) => a.replaceAll(' ', SEP)).join('|'), 'iu');
/** Not a letter or digit before / after: a whole-word edge. */
const WB = String.raw`(?<![\p{L}\p{N}])`;
const WA = String.raw`(?![\p{L}\p{N}])`;

/** Policy topics a blog post may only state through an allowlisted sentence, matched per unit and on the post's non-exempt units joined with a space. */
export const BLOG_POLICY_TOPICS: { topic: string; pattern: RegExp }[] = [
  { topic: 'cod', pattern: phrases('(?<![\\p{L}\\p{N}])COD(?![\\p{L}\\p{N}])', 'thanh toán khi nhận') },
  { topic: 'dat-coc', pattern: phrases('đặt cọc', 'tiền cọc') },
  // "đồng kiểm" as whole words. The only exemption is a colour: right after the word "màu" AND
  // followed by "tra" or "soát" ("màu đồng kiểm tra lớp sơn", "màu đồng, kiểm soát"). Without "màu"
  // ("đồng kiểm tra sản phẩm cùng shipper") or without tra/soát ("màu đồng kiểm hàng") it fails.
  { topic: 'kiem-hang', pattern: phrases('kiểm hàng', 'kiểm tra hàng', `${WB}(?<!${WB}màu )đồng kiểm${WA}`, `(?<=${WB}màu )${WB}đồng kiểm${WA}(?! (?:tra|soát)${WA})`) },
  { topic: 'doi-tra', pattern: phrases('đổi trả', `${WB}đổi mới${WA}`, 'trả hàng', 'hoàn tiền') },
  { topic: 'bao-hanh', pattern: phrases('bảo hành') },
  { topic: 'showroom', pattern: phrases('showroom', 'phòng trưng bày') },
  { topic: 'giao-lap', pattern: phrases('giao lắp', 'lắp (?:đặt )?(?:tại|tận) (?:chỗ|nơi|nhà|quán)') },
  { topic: 'gia-si', pattern: phrases('giá sỉ') },
];

const PLACEHOLDER = /\[\s*c(?:ầ|â|a)n\s*x(?:á|a)c\s*nh(?:ậ|â|a)n[^\]]{0,200}\]?/giu;
/** The placeholder in `flattenKeepBrackets` text: "[" then the letters of PLACEHOLDER, nothing between them. */
const PLACEHOLDER_FLAT = /\[c(?:ầ|â|a)nx(?:á|a)cnh(?:ậ|â|a)n/u;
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

/** Text with nothing between letters but brackets: invisible characters removed, NFC, lowercase, whitespace, punctuation and symbols other than "[" and "]" removed. */
export function flattenKeepBrackets(text: string): string {
  return text.replace(INVISIBLE, '').normalize('NFC').toLowerCase().replace(/[^\P{P}[\]]|[\s\p{Z}\p{S}]/gu, '');
}

/** The first placeholder in `text` once flattened, as an issue body; `where` names the text searched. */
function flatPlaceholder(text: string, where: string): Pick<GateIssue, 'match' | 'text'> | undefined {
  const flat = flattenKeepBrackets(text);
  const m = flat.match(PLACEHOLDER_FLAT);
  return m ? { match: m[0], text: `${where}: ${around(flat, m.index!, m.index! + m[0].length)}` } : undefined;
}

/** Comparison form used when the shared module has no normalizeSentence (before PR #4). */
const fallbackNormalize = (s: string) =>
  s.normalize('NFC').replace(/\s+/g, ' ').trim().replace(/[\s.!?…,;:]+$/u, '').toLowerCase();

/** Text of each block of rendered HTML, entities decoded by the parser, inline markup joined. */
export function htmlBlocks(html: string): string[] {
  return htmlBlocksJoinable(html).map((b) => b.text);
}

/** Blocks a sentence never goes on from or into: a heading is a title, a table cell a field of its row ("| Vị trí đặt | Cọc trang trí |"), whatever block (a paragraph) it holds. */
const UNJOINED_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'th', 'td']);

/** htmlBlocks, each with whether a sentence may go on from or into it: none of its open block tags is a heading or a table cell. */
function htmlBlocksJoinable(html: string): { text: string; joinable: boolean }[] {
  // `pre` parsed as markup (code blocks hold spans); the hidden ones kept as raw text, then skipped.
  const root = parse(html, { blockTextElements: { script: true, noscript: true, style: true } });
  const blocks: { text: string; joinable: boolean }[] = [];
  const open: string[] = [];
  let current = '';
  const flush = () => {
    if (current.trim()) blocks.push({ text: current, joinable: !open.some((t) => UNJOINED_TAGS.has(t)) });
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
          open.push(tag);
          walk(child);
          flush();
          open.pop();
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

/** Issues of one normalized form of the post's blocks, and its non-exempt units joined with one space (for topics across units). */
function scan(file: string, blocks: string[], matcher: SharedMatcher, isExempt: (unit: string) => boolean): { issues: GateIssue[]; rest: string } {
  const issues: GateIssue[] = [];
  let joined = '';
  const rest: string[] = [];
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
      rest.push(unit);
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
  return { issues, rest: rest.join(' ') };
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
    // A topic no unit of either form states: its pattern on the non-exempt units joined (exempt units left out whole).
    for (const { topic, pattern } of BLOG_POLICY_TOPICS) {
      if (issues.some((i) => i.rule === `policy:${topic}`)) continue;
      for (const { rest } of scans) {
        const m = rest.match(pattern);
        if (!m) continue;
        issues.push({ file, rule: `policy:${topic}`, match: m[0], text: around(rest, m.index!, m.index! + m[0].length) });
        break;
      }
    }
    // A placeholder no block holds whole: the post's text joined with no separator, then its source.
    if (!issues.some((i) => i.rule === 'placeholder')) {
      const hidden = flatPlaceholder(texts.join(''), 'post text')
        ?? (source === undefined ? undefined : flatPlaceholder(source.replace(FRONTMATTER, ''), 'Markdown source'));
      if (hidden) issues.push({ file, rule: 'placeholder', ...hidden });
    }
    return issues;
  } catch (error) {
    return [{ file, rule: 'gate-error', match: error instanceof Error ? error.message : String(error), text: 'the content gate could not read this post' }];
  }
}

/** The shop's confirmed claims, their other wordings and the policy page topics, compiled once per build. */
const SHOP_CLAIMS = compileClaims(confirmedClaimTexts(), policyPageTitles(), otherClaimWordings());

/**
 * The gate the build runs on a published post: a placeholder (in a block, across blocks, in the
 * Markdown source), a `findFabricated` phrase (in a block or across blocks), a mention of a claim of
 * src/data/shop-policy.json that is not the claim as stated or a policy question the next sentence
 * does not answer with a stated claim on its topic (`policy-claim`), and a value in a sentence with
 * a shop service word that no claim on that service and no catalog price writes (`policy-number`),
 * see policy-claims.ts; and a phrase of a service the shop does not offer (`policy-not-offered`,
 * the `notOffered` list of the data; an empty list adds nothing). Each block is read in both
 * normalized forms. `prices` are the catalog's prices in đồng; `claimTexts` replaces the data's
 * claims and `notOffered` the data's list (tests).
 */
export function checkPublishedPost(
  { file, html, frontmatter, source }: GateInput,
  matcher: Pick<SharedMatcher, 'findFabricated'>,
  { claimTexts, prices = [], notOffered = notOfferedServices() }: { claimTexts?: readonly string[]; prices?: readonly number[]; notOffered?: readonly NotOfferedService[] } = {},
): GateIssue[] {
  try {
    if (html === undefined) return [{ file, rule: 'gate-error', match: 'no rendered HTML', text: 'Astro could not render the post body' }];
    const claims: readonly PolicyClaim[] = claimTexts ? compileClaims(claimTexts) : SHOP_CLAIMS;
    const body = htmlBlocksJoinable(html);
    const texts = [...frontmatter, ...body.map((b) => b.text)];
    /** Blocks a cut sentence may go on from or into: body blocks other than headings and table cells. */
    const joinable = [...frontmatter.map(() => false), ...body.map((b) => b.joinable)];
    const forms = texts.map(normalizedForms);
    const issues: GateIssue[] = [];
    const seen = new Set<string>();
    const add = (issue: Omit<GateIssue, 'file'>) => {
      const key = [issue.rule, issue.match, issue.text].map((s) => s.replace(/\s+/gu, '')).join('\u0000');
      if (!seen.has(key) && seen.add(key)) issues.push({ file, ...issue });
    };
    const policy = (block: Block, add: (issue: Omit<GateIssue, 'file'>) => void, clauseOnly = false) => {
      for (const m of findClaimMentions(block, claims, prices)) add({ rule: 'policy-claim', match: m.match, text: m.context, claim: m.claim });
      for (const v of findForeignServiceValues(block, claims, prices, { clauseOnly })) add({ rule: 'policy-number', match: v.match, text: v.context, claim: v.service });
      for (const s of findNotOfferedServices(block, claims, notOffered)) add({ rule: 'policy-not-offered', match: s.match, text: s.context, claim: s.id });
    };
    for (const block of forms.flat()) {
      for (const m of block.matchAll(PLACEHOLDER)) add({ rule: 'placeholder', match: m[0], text: block });
      for (const match of matcher.findFabricated(block)) add({ rule: 'fabricated', match, text: block });
      policy(block, add);
    }
    // A sentence cut by block edges: each run of body blocks that go on into one another
    // (sentence-boundary.ts), no heading, table cell or frontmatter, for what no block holds alone.
    for (const f of [0, 1]) {
      for (const chain of chainBlocks(forms.map((p) => p[f]), joinable)) {
        if (chain.length > 1) policy(chain, (issue) => {
          if (!issues.some((i) => i.rule === issue.rule && i.match.replace(/\s+/gu, '') === issue.match.replace(/\s+/gu, '') && i.claim === issue.claim)) add(issue);
        }, true);
      }
    }
    // A fabricated phrase cut between blocks: the blocks of one form joined with a space. A policy
    // question answered (or not) by the next sentence, which may be the next block's first.
    for (const f of [0, 1]) {
      const blocks = forms.map((pair) => pair[f]);
      const joined = blocks.join(' ');
      for (const match of matcher.findFabricated(joined)) {
        if (issues.some((i) => i.rule === 'fabricated' && i.match === match)) continue;
        const start = joined.indexOf(match);
        add({ rule: 'fabricated', match, text: around(joined, start, start + match.length) });
      }
      for (const q of findUnansweredPolicyQuestions(chainBlocks(blocks, joinable), claims)) add({ rule: 'policy-claim', match: q.match, text: q.context, claim: q.claim });
    }
    if (!issues.some((i) => i.rule === 'placeholder')) {
      const hidden = flatPlaceholder(texts.join(''), 'post text')
        ?? (source === undefined ? undefined : flatPlaceholder(source.replace(FRONTMATTER, ''), 'Markdown source'));
      if (hidden) add({ rule: 'placeholder', ...hidden });
    }
    return issues;
  } catch (error) {
    return [{ file, rule: 'gate-error', match: error instanceof Error ? error.message : String(error), text: 'the content gate could not read this post' }];
  }
}

/** One line per issue: `<file>: <rule> "<match>" in: <sentence>`, then the data claim it mentions, the service word of the sentence or the service the shop does not offer. */
export function formatGateIssues(issues: GateIssue[]): string[] {
  return issues.map((i) => {
    const about = i.rule === 'policy-number' ? ` (service word "${i.claim}"; no claim of src/data/shop-policy.json holding the sentence's service words writes it, nor a catalog price)`
      : i.rule === 'policy-not-offered' ? ` (src/data/shop-policy.json notOffered: "${i.claim}")`
      : i.claim ? ` (src/data/shop-policy.json: "${i.claim}")` : '';
    return `${i.file}: ${i.rule} "${i.match}" in: ${i.text}${about}`;
  });
}
