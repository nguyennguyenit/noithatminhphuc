// Content gate for published blog posts (drafts skip it, src/lib/blog/select-posts.ts). It checks
// the text a reader is shown: the post body as RENDERED HTML (the glob loader's
// `entry.rendered.html`, made by Astro's own Markdown pipeline with the site's config) and the
// frontmatter strings the pages print (title, seoTitle, description, FAQ q/a); for placeholders
// also the Markdown file as written.
//
// What a post may not hold, anywhere:
// - a "[CẦN XÁC NHẬN ...]" placeholder (any case, spacing or block cut, accents or not);
// - leftovers that are wrong wherever they stand (the matcher's `anywhere` list: demo product
//   names, the office address the shop does not show, template hours);
// - a phrase of a service the shop does not offer (`notOffered` of src/data/shop-policy.json);
// - bare terms: a sentence with no subject that opens with a policy term and gives a number the
//   data does not write ("Đặt cọc 30%.", "Bảo hành 2 năm."), which reads as the shop's terms. Not
//   in a list item, a table cell or an FAQ answer: there the subject is the line above, the row or
//   the question ("Nhiều xưởng cam kết:" and its bullets, "Xưởng khác | Bảo hành 5 năm").
//
// What it may not hold where it SPEAKS FOR THE SHOP (shop voice):
// - a promise the shared matcher rejects (`findFabricated`: "miễn phí", "trọn đời", "24/7", ...);
// - what the shop says it does not have, written without a negation ("Shop có showroom");
// - a period, hours, a share, a sum or a distance on a policy that src/data/shop-policy.json does
//   not write, or a price that is neither a catalog price nor named a market reference price
//   (policy-claims.ts).
// Everything else is trade knowledge and is not compared with the shop's policy: market prices,
// another seller's warranty, the opening hours of the reader's café, payback sums, materials,
// styles. A post is free to teach; it may not invent what Minh Phúc promises.
//
// Shop voice, in reading order (`shopVoice` below):
// - a sentence that names the shop (SHOP_NAMES: "Minh Phúc", "chúng tôi", "shop", ...) and every
//   sentence after it in the same block (paragraph, list item, table cell, frontmatter string);
//   "shop" after a word that makes it any shop ("nhiều shop", "các shop", "coffee shop", "mở
//   shop", "shop khác") names no one;
// - the list items and table cells right after such a block ("Minh Phúc cam kết:" and its bullets,
//   "Bảng phí của Minh Phúc:" and its table), the list nested under a list item naming the shop,
//   and the cells after a cell naming the shop in its table row;
// - the whole section under a heading that names the shop, down to the next heading of the same or
//   a higher level;
// - the answer of a frontmatter FAQ whose question names the shop.
//
// How a post is read (one mechanism, no hand-written Markdown or entity handling):
// 1. Blocks. The HTML is parsed by node-html-parser, which decodes every HTML5 character
//    reference. Each block element (p, li, h1-h6, td, th, blockquote, pre, ...) is one block of the
//    text directly inside it; a nested block (`li > p`) is a block of its own. Inline elements (em,
//    strong, span, a, code, ...) are transparent: `show<span>room</span>` is "showroom". `<br>` is
//    a space. script/style/noscript/template content, comments and attribute text are not read. A
//    frontmatter string is one block of plain text.
// 2. Normalization, in two forms matched alike: invisible characters (Unicode Cf and
//    Default_Ignorable_Code_Point) removed, or made a space. Then NFC and every whitespace run one
//    space.
// 3. Placeholders across blocks: the text of every frontmatter string and block joined with no
//    separator, flattened (`flattenKeepBrackets`) and searched for "[" directly followed by
//    "cầnxácnhận" / "canxacnhan"; the same search runs on the Markdown source (YAML frontmatter
//    removed), which also covers comments and attribute text.
// Anything that throws is reported as a `gate-error` issue for the file, not a crash.
//
// Not adversarial-proof: posts are written by our own writers and this is a safety layer. These
// pass: a policy sentence that never names the shop outside a shop section (also the sentence
// BEFORE the one naming it, and "mình" alone), a table column under a header cell naming the shop,
// a term and its value in two table cells, lookalike letters, claims in attributes or images.
//
// Pure: the caller passes the matcher module (load-posts.ts imports it at build time, tests import
// it directly).
import { HTMLElement, parse, TextNode, type Node } from 'node-html-parser';
import { confirmedClaimTexts, notOfferedServices, policyPageTitles } from '../shop-policy/shop-policy.ts';
import { otherClaimWordings } from '../shop-policy/nationwide-delivery.ts';
import { compileClaims, findBareTerms, findClaimMentions, findForeignServiceValues, findNotOfferedServices, type NotOfferedService, type PolicyClaim } from './policy-claims.ts';

/** The part of tests/helpers/fabricated-content.mjs the gate reads. */
export interface SharedMatcher {
  /** Fabricated phrases of `text`: every list for shop voice (the default), the `anywhere` list only for trade knowledge. */
  findFabricated(text: string, voice?: 'shop' | 'anywhere'): string[];
}

export interface GateInput {
  /** Project-relative path, for the error message. */
  file: string;
  /** Rendered HTML of the body (`entry.rendered.html`); undefined when Astro could not render it. */
  html: string | undefined;
  /** Frontmatter strings readers see (title, seoTitle, description), plain text, each read on its own. */
  frontmatter: string[];
  /** Frontmatter FAQ: an answer is shop voice when its question names the shop. */
  faq?: readonly { q: string; a: string }[];
  /** The post file as written (frontmatter included), for the placeholder search; omitted when not on disk. */
  source?: string;
}

export interface GateIssue {
  file: string;
  rule: 'placeholder' | 'fabricated' | 'gate-error' | 'policy-claim' | 'policy-number' | 'policy-not-offered';
  /** The matched text (the error message for `gate-error`). */
  match: string;
  /** The text it was found in, or the text around a match that spans blocks. */
  text: string;
  /** For `policy-claim`: the claim of src/data/shop-policy.json the text contradicts; for `policy-number`: the service word of the sentence; for `policy-not-offered`: the id of the service in `notOffered`. */
  claim?: string;
}

/** Names by which a post speaks for the shop, as whole words, any case. */
export const SHOP_NAMES = ['minh phúc', 'minh phuc', 'noithatminhphuc', 'chúng tôi', 'chúng mình', 'bên mình', 'bên em', 'bên tôi', 'shop'];
/** Words before "shop" that make it any shop, not this one ("nhiều shop", "coffee shop", "mở shop"); "shop khác" is another one too. */
const ANY_SHOP_BEFORE = ['nhiều', 'các', 'những', 'mọi', 'mỗi', 'vài', 'số', 'chủ', 'coffee', 'mở'];
const SHOP_NAME = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${SHOP_NAMES.filter((n) => n !== 'shop').map((n) => n.replaceAll(' ', '\\s+')).join('|')}|(?<!(?:${ANY_SHOP_BEFORE.join('|')})\\s)shop(?!\\s+khác))(?![\\p{L}\\p{N}])`,
  'iu',
);

const PLACEHOLDER = /\[\s*c(?:ầ|â|a)n\s*x(?:á|a)c\s*nh(?:ậ|â|a)n[^\]]{0,200}\]?/giu;
/** The placeholder in `flattenKeepBrackets` text: "[" then the letters of PLACEHOLDER, nothing between them. */
const PLACEHOLDER_FLAT = /\[c(?:ầ|â|a)nx(?:á|a)cnh(?:ậ|â|a)n/u;
/** YAML frontmatter at the top of a Markdown file. */
const FRONTMATTER = /^﻿?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

/** Elements whose text is a block of its own; every other element is inline (transparent). */
const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'caption', 'dd', 'details', 'div', 'dl', 'dt',
  'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li',
  'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'tbody', 'td', 'tfoot', 'th',
  'thead', 'tr', 'ul',
]);
/** Elements whose content a browser does not show as text. */
const HIDDEN_TAGS = new Set(['script', 'style', 'noscript', 'template']);
const HEADING = /^h([1-6])$/;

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

/** A block of the post in reading order. */
interface Block {
  text: string;
  /** Heading level 1-6; undefined for any other block. */
  heading?: number;
  /** A list item or a table cell, or a block inside one. */
  listItem: boolean;
  /** How many lists the block is nested in; 0 outside a list. */
  depth?: number;
  /** The table row of a cell (a number per row of the post); undefined outside a table. */
  row?: number;
}

/** Each block of rendered HTML with what the shop-voice rule needs to know about it; entities decoded by the parser, inline markup joined. */
function htmlBlockList(html: string): Block[] {
  // `pre` parsed as markup (code blocks hold spans); the hidden ones kept as raw text, then skipped.
  const root = parse(html, { blockTextElements: { script: true, noscript: true, style: true } });
  const blocks: Block[] = [];
  let current = '';
  let rows = 0;
  /** Where a block stands: list nesting depth, and its table row when it is in a cell. */
  type Place = { depth: number; row?: number };
  const flush = (tag: string, { depth, row }: Place) => {
    if (current.trim()) blocks.push({ text: current, heading: HEADING.test(tag) ? Number(tag[1]) : undefined, listItem: depth > 0 || row !== undefined, depth, row });
    current = '';
  };
  const walk = (node: Node, tag: string, place: Place) => {
    for (const child of node.childNodes) {
      if (child instanceof TextNode) {
        current += child.text;
      } else if (child instanceof HTMLElement) {
        const childTag = child.rawTagName?.toLowerCase() ?? '';
        if (HIDDEN_TAGS.has(childTag)) continue;
        if (childTag === 'br') current += ' ';
        else if (BLOCK_TAGS.has(childTag)) {
          const inside: Place = childTag === 'li' ? { ...place, depth: place.depth + 1 } : childTag === 'tr' ? { ...place, row: ++rows } : place;
          flush(tag, place);
          walk(child, childTag, inside);
          flush(childTag, inside);
        } else walk(child, tag, place);
      }
    }
  };
  walk(root, '', { depth: 0 });
  flush('', { depth: 0 });
  return blocks;
}

/** Text of each block of rendered HTML, entities decoded by the parser, inline markup joined. */
export function htmlBlocks(html: string): string[] {
  return htmlBlockList(html).map((b) => b.text);
}

/** The two normalized forms of a block: invisible characters removed, and made a space. */
export function normalizedForms(text: string): [string, string] {
  const tidy = (s: string) => s.normalize('NFC').replace(/\s+/gu, ' ').trim();
  return [tidy(text.replace(INVISIBLE, '')), tidy(text.replace(INVISIBLE, ' '))];
}

/** Up to 60 characters of `text` on each side of [start, end), for an error message. */
const around = (text: string, start: number, end: number) => text.slice(Math.max(0, start - 60), end + 60).trim();

/** Where the first sentence of normalized `text` that names the shop starts; -1 when none does. */
function shopSentenceStart(text: string): number {
  let start = 0;
  for (const sentence of text.split(/(?<=[.!?？…]) /u)) {
    if (SHOP_NAME.test(sentence)) return start;
    start += sentence.length + 1;
  }
  return -1;
}

/**
 * For each block (normalized, in reading order), where its shop voice starts: an offset into the
 * text, or -1 when the block is trade knowledge (see the header). `faqQuestion[i]` is true for a
 * frontmatter FAQ question, whose answer is the next block.
 */
export function shopVoice(blocks: readonly Omit<Block, 'text'>[], texts: readonly string[], faqQuestion: readonly boolean[] = []): number[] {
  let section: number | undefined; // level of the heading naming the shop whose section we are in
  let list = false; // the list items and table cells that follow a block in shop voice
  let under: number | undefined; // depth of a list item naming the shop: the deeper items after it are its list
  let row: number | undefined; // table row with a cell naming the shop: the cells after it speak for the shop
  let answer = false; // the next block answers an FAQ question naming the shop
  return texts.map((text, i) => {
    const { heading, listItem, depth = 0, row: ownRow } = blocks[i];
    const own = shopSentenceStart(text);
    if (answer) {
      answer = false;
      return 0;
    }
    if (faqQuestion[i]) {
      answer = own >= 0;
      return own;
    }
    if (heading !== undefined) {
      list = false;
      if (section !== undefined && heading <= section) section = undefined;
      if (section === undefined && own >= 0) section = heading;
      return section !== undefined ? 0 : -1;
    }
    if (section !== undefined) return 0;
    if (!listItem) {
      list = own >= 0;
      under = row = undefined;
      return own;
    }
    if (under !== undefined && depth <= under) under = undefined;
    if (list || under !== undefined || (ownRow !== undefined && ownRow === row)) return 0;
    if (own >= 0) [under, row] = [ownRow === undefined ? depth : undefined, ownRow];
    return own;
  });
}

/** The shop's confirmed claims, their other wordings and the policy page topics, compiled once per build. */
const SHOP_CLAIMS = compileClaims(confirmedClaimTexts(), policyPageTitles(), otherClaimWordings());

/**
 * The gate the build runs on a published post (see the header). `prices` are the catalog's prices
 * in đồng; `claimTexts` replaces the data's claims and `notOffered` the data's list (tests).
 */
export function checkPublishedPost(
  { file, html, frontmatter, faq = [], source }: GateInput,
  matcher: SharedMatcher,
  { claimTexts, prices = [], notOffered = notOfferedServices() }: { claimTexts?: readonly string[]; prices?: readonly number[]; notOffered?: readonly NotOfferedService[] } = {},
): GateIssue[] {
  try {
    if (html === undefined) return [{ file, rule: 'gate-error', match: 'no rendered HTML', text: 'Astro could not render the post body' }];
    const claims: readonly PolicyClaim[] = claimTexts ? compileClaims(claimTexts) : SHOP_CLAIMS;
    const plain: Omit<Block, 'text'> = { listItem: false };
    const body = htmlBlockList(html);
    // Frontmatter strings first, then the body: what the frontmatter says does not carry into the body.
    const head = [...frontmatter.map(() => plain), ...faq.flatMap(() => [plain, plain])];
    const texts = [...frontmatter, ...faq.flatMap(({ q, a }) => [q, a]), ...body.map((b) => b.text)];
    const faqQuestion = [...frontmatter.map(() => false), ...faq.flatMap(() => [true, false])];
    /** Blocks whose sentences stand on their own: bare terms are read there. */
    const standsAlone = [...frontmatter.map(() => true), ...faq.flatMap(() => [true, false]), ...body.map((b) => !b.listItem)];
    const forms = texts.map(normalizedForms);
    const issues: GateIssue[] = [];
    const seen = new Set<string>();
    const add = (issue: Omit<GateIssue, 'file'>) => {
      const key = [issue.rule, issue.match, issue.text].map((s) => s.replace(/\s+/gu, '')).join('\u0000');
      if (!seen.has(key) && seen.add(key)) issues.push({ file, ...issue });
    };
    for (const f of [0, 1]) {
      const normal = forms.map((pair) => pair[f]);
      const voice = [...shopVoice(head, normal.slice(0, head.length), faqQuestion), ...shopVoice(body, normal.slice(head.length))];
      const shop: string[] = [];
      normal.forEach((block, i) => {
        for (const m of block.matchAll(PLACEHOLDER)) add({ rule: 'placeholder', match: m[0], text: block });
        for (const match of matcher.findFabricated(block, 'anywhere')) add({ rule: 'fabricated', match, text: block });
        for (const s of findNotOfferedServices(block, claims, notOffered)) add({ rule: 'policy-not-offered', match: s.match, text: s.context, claim: s.id });
        // Bare terms in the text that does not speak for the shop (shop voice has the stricter checks below).
        if (standsAlone[i]) {
          for (const m of findBareTerms(voice[i] < 0 ? block : block.slice(0, voice[i]), claims, prices)) add({ rule: 'policy-claim', match: m.match, text: block, claim: m.claim });
        }
        if (voice[i] < 0) return;
        const said = block.slice(voice[i]);
        shop.push(said);
        /** The text around `match` in the whole block (the checks read `said` only), else the context the check gave. */
        const shown = (match: string, context: string) => {
          const at = block.indexOf(match, voice[i]);
          return at < 0 ? context : around(block, at, at + match.length);
        };
        for (const match of matcher.findFabricated(said)) add({ rule: 'fabricated', match, text: block });
        for (const m of findClaimMentions(said, claims, prices, SHOP_NAME)) add({ rule: 'policy-claim', match: m.match, text: shown(m.match, m.context), claim: m.claim });
        for (const v of findForeignServiceValues(said, claims, prices, SHOP_NAME)) add({ rule: 'policy-number', match: v.match, text: shown(v.match, v.context), claim: v.service });
      });
      // A fabricated phrase cut between blocks: the blocks joined with a space.
      for (const [joined, voiceOf] of [[normal.join(' '), 'anywhere'], [shop.join(' '), 'shop']] as const) {
        for (const match of matcher.findFabricated(joined, voiceOf)) {
          if (issues.some((i) => i.rule === 'fabricated' && i.match === match)) continue;
          const start = joined.indexOf(match);
          add({ rule: 'fabricated', match, text: around(joined, start, start + match.length) });
        }
      }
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

/** One line per issue: `<file>: <rule> "<match>" in: <text>`, then the data claim it contradicts, the service word of the sentence or the service the shop does not offer. */
export function formatGateIssues(issues: GateIssue[]): string[] {
  return issues.map((i) => {
    const about = i.rule === 'policy-number' ? ` (service word "${i.claim}"; no claim of src/data/shop-policy.json on that service writes it, nor a catalog price; a market price needs "tham khảo" or "thị trường" in its sentence)`
      : i.rule === 'policy-not-offered' ? ` (src/data/shop-policy.json notOffered: "${i.claim}")`
      : i.claim ? ` (src/data/shop-policy.json: "${i.claim}")` : '';
    return `${i.file}: ${i.rule} "${i.match}" in: ${i.text}${about}`;
  });
}
