// Sentence units of a text or HTML string: the one normalization every copy gate runs before it
// compares sentences (findFabricated in tests/helpers/fabricated-content.mjs, the policy-page guard
// in tests/helpers/policy-checker.mjs). Pure: no I/O, no state, same input -> same output.
//
// Why: a unit is what an allowlist sentence must equal as a whole to be exempt. Cutting a unit at a
// line break, a tag or an entity lets a qualifier ("Không") end up in a unit of its own and the
// allowlist sentence after it pass ("Không\nbảo hành 1 năm.", "Không bảo hành <strong>1 năm.</strong>").
// So markup and layout never cut a sentence; only sentence punctuation and block elements do.
//
// Rules, applied in this order:
//  1. Unicode NFC.
//  2. HTML comments and <script>, <style>, <svg>, <template> elements (contents included, also the
//     self-closing `<script … />` of Astro sources) are dropped.
//  3. Every tag's attribute values (quoted or bare) are taken out as `attributes` units; the tag then
//     becomes, in the text:
//       - a block boundary when it opens or closes a block element (BLOCK_TAGS: p, li, div, h1–h6,
//         ul, ol, tr, td, section, article, header, footer, blockquote, …);
//       - one space for <br> (<br>, <br/>, <br />): a line break inside a sentence, not a boundary;
//       - nothing for every other tag (inline elements, any case, nested or not: strong, em, span, a,
//         b, i, …; unknown elements and components too), so the words on both sides join up.
//  4. A `name="value"` / `name='value'` pair left outside any tag (source code, a copied attribute)
//     is taken out the same way: its value becomes an `attributes` unit, the pair a block boundary.
//  5. Character references are decoded (&nbsp; &#160; &#xA0; &amp; …).
//  6. Invisible characters (zero-width, BOM, soft hyphen) are dropped and every run of whitespace
//     (spaces, tabs, \r, \n, no-break spaces) becomes one space.
//  7. Cut into units at block boundaries and after . ! ? … followed by whitespace. Never at a line
//     break, a tag, a dash or a colon.
// Units are trimmed; a unit without a letter or digit is dropped. Attribute values go through rules
// 5–7 (they hold text, not markup). Inputs given as an array are independent blocks: a unit never
// spans two elements.

const BLOCK = '\u{E000}'; // private-use: not whitespace, never in copy, survives rule 6

/** Elements whose start or end tag is a block boundary (rule 3). Every other tag is inline. */
export const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'body', 'button', 'caption', 'dd', 'details', 'dialog',
  'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4',
  'h5', 'h6', 'head', 'header', 'hgroup', 'hr', 'html', 'label', 'legend', 'li', 'link', 'main', 'menu',
  'meta', 'nav', 'noscript', 'ol', 'optgroup', 'option', 'p', 'pre', 'section', 'select', 'summary',
  'table', 'tbody', 'td', 'textarea', 'tfoot', 'th', 'thead', 'title', 'tr', 'ul',
]);

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ndash: '\u2013', mdash: '\u2014',
  hellip: '\u2026', lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d', shy: '\u00ad',
  zwsp: '\u200b', zwj: '\u200d', zwnj: '\u200c', copy: '\u00a9', middot: '\u00b7', bull: '\u2022',
};

/** Decodes numeric (&#160; &#xA0;) and common named (&nbsp; &amp; …) character references. */
export const decodeEntities = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    return NAMED_ENTITIES[e.toLowerCase()] ?? m;
  });

const QUOTED = `"[^"]*"|'[^']*'`;
const DROPPED = new RegExp(
  `<!--[\\s\\S]*?-->|<(script|style|svg|template)(?=[\\s/>])(?:[^'"<>]|${QUOTED})*?(?:\\/>|>[\\s\\S]*?<\\/\\1\\s*>)`,
  'gi',
);
// A start or end tag: `<`, an element name followed by whitespace, `/` or `>`, then attributes
// (quoted values may hold `>`). `i<n;` or `a < b` in source code is not a tag.
const TAG = new RegExp(`<(\\/?)([a-z][\\w:-]*)(?=[\\s/>])((?:[^'"<>]|${QUOTED})*)>`, 'gi');
const TAG_ATTR = /([^\s=<>/"']+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
const BARE_ATTR = /[\w:.-]+\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const INVISIBLE = /[\u200b-\u200d\ufeff\u00ad]/g;
const CUT = new RegExp(`${BLOCK}|(?<=[.!?\u2026])\\s+`, 'u');

// Rules 5–7 on text without markup.
const cut = (text) =>
  decodeEntities(text)
    .normalize('NFC')
    .replace(INVISIBLE, '')
    .replace(/\s+/gu, ' ')
    .split(CUT)
    .map((u) => u.trim())
    .filter((u) => /[\p{L}\p{N}]/u.test(u));

/**
 * Sentence units of `input` (a string of text or HTML, or an array of such strings read as separate
 * blocks), per the rules at the top of this file.
 * @param {string | readonly string[]} input
 * @returns {{ text: string[], attributes: string[] }} `text`: the units of the text a reader sees,
 *   in document order; `attributes`: the units of every attribute value, in document order.
 */
export function sentenceUnits(input) {
  const text = [];
  const attributes = [];
  for (const block of typeof input === 'string' ? [input] : input) {
    const values = [];
    const markupFree = block
      .normalize('NFC')
      .replace(DROPPED, BLOCK)
      .replace(TAG, (_, close, name, attrs) => {
        for (const m of attrs.matchAll(TAG_ATTR)) values.push(m[2] ?? m[3] ?? m[4]);
        const tag = name.toLowerCase();
        if (tag === 'br') return ' ';
        return BLOCK_TAGS.has(tag) ? BLOCK : '';
      })
      .replace(BARE_ATTR, (_, dq, sq) => {
        values.push(dq ?? sq);
        return BLOCK;
      });
    text.push(...cut(markupFree));
    for (const v of values) attributes.push(...cut(v));
  }
  return { text, attributes };
}
