// Sentence units of HTML or plain text: the one normalization every copy gate runs before it compares
// sentences (findFabricated in tests/helpers/fabricated-content.mjs, the policy-page guard in
// tests/helpers/policy-checker.mjs, later the blog gate). Pure: no I/O, no state.
//
// Why: a unit is what an allowlist sentence must equal as a whole to be exempt. If markup, layout or
// an invisible character cuts a unit, a qualifier ("Không") lands in a unit of its own and the
// allowlist sentence after it passes. So only block elements and sentence punctuation cut.
//
// HTML is read by parse5 (spec-compliant tokenizer and tree builder); this file never matches tags or
// decodes character references itself. Two hand-written versions of that leaked (see
// tests/fixtures/legacy-sentence-units.mjs and tests/legacy-leaks.test.mjs).
//
// HTML rules (htmlUnits / nodeUnits):
//  1. parse5 parses (parseFragment, scripting disabled so <noscript> content is read as markup) and
//     decodes every character reference (all HTML5 names, numeric, legacy forms without `;`).
//  2. The DOM tree is walked; text nodes are concatenated in document order into segments. Comments
//     and the contents of <script>, <style> and of a plain <template> (template.content) are skipped
//     and leave nothing behind (no space, no boundary). A <template shadowrootmode> (or the older
//     `shadowroot`) is a declarative shadow root the browser shows: its content is read.
//  3. <svg> is inline, never a boundary. Inside it only rendered text is read: the text of <text>,
//     <tspan>, <textPath>, and the content of <foreignObject> read as HTML (block elements in it cut).
//     The contents of SVG_SKIPPED_ELEMENTS (script, style, title, desc, metadata) and any other text
//     of the svg (whitespace between shapes) are skipped.
//  4. A new segment starts on both sides of an HTML BLOCK_ELEMENTS element. <br> adds one space.
//     Every other element (label, button, option, select, textarea, title, span, a, strong, noscript,
//     details, summary, caption, legend, unknown and custom elements, …) is inline: its text joins
//     the text around it.
//  5. Every attribute value of every element (dropped ones included), as decoded by parse5, is cut on
//     its own into `attributes` units.
//  6. The attribute values a reader or a screen reader meets in place (renderedValues: `alt` of <img>,
//     <area> and <input type=image>; `value` and `placeholder` of an <input> whose type is not
//     hidden) are also read as inline text at the element's position, with a space on each side, in
//     the segment of the block around the element: "<p>Không <img alt="Bảo hành 1 năm."></p>" is
//     one unit "Không Bảo hành 1 năm.". They stay in `attributes` too (rule 5).
// Plain-text rules (plainUnits): the string is copy already (a title, a meta value, a JSON-LD string):
// no tag is stripped, no reference decoded, no comment or script removed.
// Both then run normalizeText and cut each segment after . ! ? … followed by whitespace. Never at a
// line break, a tag, a dash or a colon. A unit without a letter or digit is dropped.
//
// Unit metadata (sentenceUnitContexts, nodeUnitDetails), for gates that look at neighbouring units
// (findFabricated): each unit as { text, segment }. `segment`: index of the run of text between block
// boundaries the unit was cut from (units of one segment were cut only after . ! ? …). Units are
// grouped in contexts, streams in which adjacency means something: the text of one HTML block, one
// attribute value, one plain-text block. sentenceUnits and nodeUnits are the same units, text only.
import { parse, parseFragment } from 'parse5';

/** Elements that cut a sentence on both sides. Every other element is inline. */
export const BLOCK_ELEMENTS = new Set([
  'p', 'div', 'li', 'ul', 'ol', 'dl', 'dt', 'dd', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article',
  'header', 'footer', 'nav', 'aside', 'main', 'blockquote', 'table', 'tr', 'td', 'th', 'figure',
  'figcaption', 'hr', 'pre', 'address', 'form', 'fieldset',
]);
/** HTML elements whose content is never read as text (their attribute values still are). A <template>
 * is skipped unless it is a declarative shadow root (rule 2). */
export const SKIPPED_ELEMENTS = new Set(['script', 'style', 'template']);
/** SVG elements whose content is never read as text (rule 3). */
export const SVG_SKIPPED_ELEMENTS = new Set(['script', 'style', 'title', 'desc', 'metadata']);
/** SVG elements whose text is rendered (rule 3). */
export const SVG_TEXT_ELEMENTS = new Set(['text', 'tspan', 'textPath']);
/** Attribute values of `el` read in place as inline text (rule 6). */
export function renderedValues(el) {
  const name = el.tagName;
  if (name === 'img' || name === 'area') return [attrOf(el, 'alt')].filter((v) => v !== undefined);
  if (name !== 'input') return [];
  const type = (attrOf(el, 'type') ?? '').toLowerCase(); // enumerated: ASCII case-insensitive, never trimmed
  if (type === 'hidden') return [];
  return [...(type === 'image' ? [attrOf(el, 'alt')] : []), attrOf(el, 'value'), attrOf(el, 'placeholder')].filter((v) => v !== undefined);
}

const PARSE_OPTIONS = { scriptingEnabled: false };
/** parse5 fragment of an HTML string (the tree nodeUnits walks). */
export const parseHtmlFragment = (html) => parseFragment(html, PARSE_OPTIONS);
/** parse5 document of a whole page (<head> and <body> kept apart), each element with its
 * sourceCodeLocation (offsets into `html`, for checks on the source as written). */
export const parseHtmlDocument = (html) => parse(html, { ...PARSE_OPTIONS, sourceCodeLocationInfo: true });

// Named exceptions to the property classes below: default-ignorable or symbol (So) characters that
// fonts draw as an empty cell (braille blank, Hangul fillers, Mongolian vowel separator), and the
// object replacement character U+FFFC (a blank box or nothing where no object is attached). They read
// as a gap, so they become a space before the invisible characters are dropped.
const BLANK_GLYPHS = /[\u2800\u115F\u1160\u3164\uFFA0\u180E\uFFFC]/gu;
// Dropped: default-ignorable, format (Cf), private-use (Co, U+E000…) and the combining grapheme
// joiner. Turned into a space: separators (Zs, Zl, Zp), NEL, whitespace, controls (Cc).
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}\p{Co}\u034f]/gu;
const SPACES = /[\p{Zs}\p{Zl}\p{Zp}\u0085\s\p{Cc}]+/gu;
const CUT = /(?<=[.!?\u2026]) /u;
const READABLE = /[\p{L}\p{N}]/u;

/**
 * NFC, blank-cell glyphs as spaces, invisible characters dropped, every run of spacing or control
 * characters one space, trimmed.
 */
export const normalizeText = (s) =>
  s.normalize('NFC').replace(BLANK_GLYPHS, ' ').replace(INVISIBLE, '').replace(SPACES, ' ').trim();

/** Units of one segment: normalized, cut after . ! ? … followed by whitespace. */
const cut = (segment) => normalizeText(segment).split(CUT).map((u) => u.trim()).filter((u) => READABLE.test(u));

/** Units of a plain-text string (no markup read, no reference decoded). */
export const plainUnits = (text) => cut(text);

const childrenOf = (node) => (node.tagName === 'template' ? node.content.childNodes : node.childNodes ?? []);
const isShadowRoot = (el) => el.attrs.some((a) => a.name === 'shadowrootmode' || a.name === 'shadowroot');

// Reading modes of the walk: 'html' (text read, blocks cut), 'svg' (inside <svg>, text not rendered),
// 'svgtext' (inside <text>/<tspan>/<textPath>, text read), 'skip' (nothing read but attribute values).
function modeOf(el, parent) {
  const name = el.tagName;
  if (parent === 'skip') return 'skip';
  if (parent === 'svg' || parent === 'svgtext') {
    if (SVG_SKIPPED_ELEMENTS.has(name)) return 'skip';
    if (name === 'foreignObject') return 'html';
    return SVG_TEXT_ELEMENTS.has(name) ? 'svgtext' : parent;
  }
  if (name === 'template') return isShadowRoot(el) ? 'html' : 'skip';
  if (SKIPPED_ELEMENTS.has(name)) return 'skip';
  return name === 'svg' ? 'svg' : 'html';
}

/**
 * Units of a parse5 node (a fragment, a document or an element) and everything under it, with their
 * metadata (top of file). `omit`: elements left out entirely, text and attribute values (the policy
 * guard reads a <main> without its <article>).
 * @returns {{ text: Unit[], attributes: Unit[][] }} `text`: the units of the text a reader sees, in
 *   document order (one context); `attributes`: the units of each attribute value, one context per
 *   value, in document order. Unit: { text: string, segment: number }.
 */
export function nodeUnitDetails(root, { omit } = {}) {
  const segments = [''];
  const values = [];
  const add = (s) => { segments[segments.length - 1] += s; };
  const walk = (node, mode) => {
    for (const child of childrenOf(node)) {
      if (child.nodeName === '#text') {
        if (mode === 'html' || mode === 'svgtext') add(child.value);
        continue;
      }
      if (!child.tagName || omit?.has(child)) continue; // comment, doctype, omitted
      for (const a of child.attrs) values.push(a.value);
      const childMode = modeOf(child, mode);
      const inHtml = mode === 'html' && childMode === 'html';
      if (inHtml) for (const v of renderedValues(child)) add(` ${v} `);
      if (inHtml && child.tagName === 'br') add(' ');
      else if (inHtml && BLOCK_ELEMENTS.has(child.tagName)) {
        segments.push('');
        walk(child, childMode);
        segments.push('');
      } else walk(child, childMode);
    }
  };
  if (root.tagName) for (const a of root.attrs) values.push(a.value);
  walk(root, root.tagName ? modeOf(root, 'html') : 'html');
  return {
    text: segments.flatMap((seg, segment) => cut(seg).map((text) => ({ text, segment }))),
    attributes: values.map((v) => cut(v).map((text) => ({ text, segment: 0 }))),
  };
}

const texts = (units) => units.map((u) => u.text);

/**
 * Units of a parse5 node (nodeUnitDetails without metadata).
 * @returns {{ text: string[], attributes: string[] }} `text`: the units of the text a reader sees, in
 *   document order; `attributes`: the units of every attribute value, in document order.
 */
export function nodeUnits(root, options) {
  const d = nodeUnitDetails(root, options);
  return { text: texts(d.text), attributes: d.attributes.flatMap(texts) };
}

/** Units of an HTML string (rules above). */
export const htmlUnits = (html) => nodeUnits(parseHtmlFragment(html));

/**
 * Units of `input` with their metadata, grouped in contexts (top of file): `input` is an HTML string,
 * or an array of blocks read separately (a unit never spans two blocks), each an HTML string or
 * `{ text }` for plain text (plainUnits).
 * @param {string | readonly (string | { text: string })[]} input
 * @returns {{ text: Unit[][], attributes: Unit[][] }} one context per block of text, one per attribute value.
 */
export function sentenceUnitContexts(input) {
  const text = [];
  const attributes = [];
  for (const block of typeof input === 'string' ? [input] : input) {
    if (typeof block === 'string') {
      const d = nodeUnitDetails(parseHtmlFragment(block));
      text.push(d.text);
      attributes.push(...d.attributes);
    } else text.push(plainUnits(block.text).map((t) => ({ text: t, segment: 0 })));
  }
  return { text, attributes };
}

/**
 * Units of `input` (sentenceUnitContexts without metadata or contexts).
 * @param {string | readonly (string | { text: string })[]} input
 * @returns {{ text: string[], attributes: string[] }}
 */
export function sentenceUnits(input) {
  const { text, attributes } = sentenceUnitContexts(input);
  return { text: text.flatMap(texts), attributes: attributes.flatMap(texts) };
}

// ---------------------------------------------------------------- tree helpers for the gates
/**
 * Every element under `node` (template content included), document order, that is named `match`
 * (a string) or for which `match(element)` is true (a function).
 */
export function findElements(node, match) {
  const test = typeof match === 'string' ? (el) => el.tagName === match : match;
  const out = [];
  const walk = (n) => {
    for (const c of childrenOf(n)) {
      if (!c.tagName) continue;
      if (test(c)) out.push(c);
      walk(c);
    }
  };
  walk(node);
  return out;
}
/** Decoded value of an attribute (parse5 lower-cases HTML attribute names), or undefined. */
export const attrOf = (el, name) => el.attrs.find((a) => a.name === name)?.value;
/** Concatenated text-node content directly and deeply under `el` (raw text of <script>, <title>). */
export const textContent = (el) =>
  childrenOf(el).map((c) => (c.nodeName === '#text' ? c.value : c.tagName ? textContent(c) : '')).join('');
