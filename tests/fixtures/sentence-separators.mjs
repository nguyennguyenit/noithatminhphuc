// Ways to put markup, layout or an invisible character between a qualifier ("Không") and the sentence
// after it, for the property tests of the copy gates (tests/fabricated-content.test.mjs,
// tests/policy-guard.test.mjs). None of them is a sentence boundary: the qualifier and the sentence
// must end up in one unit, so an allowlist sentence never passes with a qualifier in front of it.
// Real block boundaries (<p>, <div>, <li>, …) cut the units by design (BLOCK_SEPARATORS, BLOCK_PAIRS):
// findFabricated still matches across them and takes the exemption away from an allowlist sentence
// next to an unfinished fragment; the policy guard reports the orphan qualifier.
import { BLOCK_ELEMENTS } from '../helpers/sentence-units.mjs';

/** Qualifiers that turn an allowlist sentence into a different claim. */
export const PREFIXES = ['Không', 'Hết', 'Chưa'];

const INVISIBLES = ['\u200b', '\u200e', '\u200f', '\u034f', '\u2060', '\u00ad', '\ufeff', '\u0085', '\u2028', '\u2029', '\uFE0F', '\uE000'];
const hex = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;

/** name -> (prefix, sentence) -> HTML. */
export const SEPARATORS = {
  '<strong> around the sentence': (p, s) => `${p} <strong>${s}</strong>`,
  '<strong> around the prefix': (p, s) => `<strong>${p}</strong> ${s}`,
  '<span> around the sentence': (p, s) => `${p} <span>${s}</span>`,
  '<a> around the prefix': (p, s) => `<a href="/">${p}</a> ${s}`,
  'comment': (p, s) => `${p}<!-- x -->${s}`,
  '<svg>': (p, s) => `${p}<svg></svg>${s}`,
  '<script>': (p, s) => `${p}<script>x</script>${s}`,
  '<style>': (p, s) => `${p}<style>x</style>${s}`,
  '<template>': (p, s) => `${p}<template>x</template>${s}`,
  ...Object.fromEntries(['&nbsp;', '&#160;', '&ensp;', '&NewLine;', '&Tab;', '&NegativeThinSpace;', '&#57344;']
    .map((e) => [e, (p, s) => `${p}${e}${s}`])),
  ...Object.fromEntries(INVISIBLES.map((c) => [hex(c), (p, s) => `${p}${c}${s}`])),
  '\\n': (p, s) => `${p}\n${s}`,
  '\\r\\n': (p, s) => `${p}\r\n${s}`,
  '<br>': (p, s) => `${p}<br>${s}`,
  ...Object.fromEntries(['label', 'button', 'option', 'select', 'textarea', 'title']
    .map((tag) => [`<${tag}> around the prefix`, (p, s) => `<${tag}>${p}</${tag}> ${s}`])),
};

/** Block elements between the prefix and the sentence: a unit boundary by design. */
export const BLOCK_SEPARATORS = {
  '<p>': (p, s) => `${p}<p>${s}</p>`,
  '<div>': (p, s) => `<div>${p}</div><div>${s}</div>`,
  '<li>': (p, s) => `<ul><li>${p}</li><li>${s}</li></ul>`,
};

// Every element of BLOCK_ELEMENTS, as `<x>…</x>` inside the parent it needs to be parsed as itself
// (fragment parsing drops a <li>, <tr> or <td> outside its list or table). `hr` is a void element:
// BLOCK_PAIRS puts it between the two words instead.
const PARENT = { li: 'ul', dt: 'dl', dd: 'dl', tr: 'table', td: 'tr', th: 'tr' };
const OPEN = { ul: '<ul>', dl: '<dl>', table: '<table>', tr: '<table><tr>' };
const CLOSE = { ul: '</ul>', dl: '</dl>', table: '</table>', tr: '</tr></table>' };
const inner = (el, s) => (el === 'tr' ? `<tr><td>${s}</td></tr>` : el === 'table' ? `<table><tr><td>${s}</td></tr></table>` : `<${el}>${s}</${el}>`);
const full = (el, s) => (PARENT[el] ? `${OPEN[PARENT[el]]}${inner(el, s)}${CLOSE[PARENT[el]]}` : inner(el, s));
const PAIRED = [...BLOCK_ELEMENTS].filter((el) => el !== 'hr');

/**
 * name -> (left, right) -> HTML: every ordered pair of block elements side by side, `left` in the
 * first, `right` in the second (siblings in one parent when both need the same one: `</li><li>`,
 * `</td><td>`, `</tr><tr>`, `</dt><dd>`), plus `<hr>` between.
 */
export const BLOCK_PAIRS = {
  ...Object.fromEntries(PAIRED.flatMap((a) => PAIRED.map((b) => [`</${a}><${b}>`, (l, r) => (PARENT[a] && PARENT[a] === PARENT[b]
    ? `${OPEN[PARENT[a]]}${inner(a, l)}${inner(b, r)}${CLOSE[PARENT[a]]}`
    : `${full(a, l)}${full(b, r)}`)]))),
  '<hr>': (l, r) => `${l}<hr>${r}`,
};

/**
 * name -> (left, right) -> HTML for two words that a space separated in a claim: the space replaced
 * by another layout character, a reference or <br>, or kept next to markup that is not a boundary
 * (inline tag, comment, template, svg, script, invisible character).
 */
export const NON_BLOCK_JOINS = {
  ...Object.fromEntries(['\n', '\r\n', '\t', ' \n\t ', '\u00a0', '\u2028', '\u2029', '\u0085', '\u3000', '\u2800',
    '&nbsp;', '&#160;', '&NewLine;', '&Tab;', '<br>', '<br/>', ' <br /> ']
    .map((sep) => [JSON.stringify(sep), (l, r) => `${l}${sep}${r}`])),
  'inline tag around the right word': (l, r) => `${l} <span>${r}</span>`,
  'inline tag around the left word': (l, r) => `<strong>${l}</strong> ${r}`,
  'nested inline tags': (l, r) => `<a href="/"><em>${l}</em></a> <b><i>${r}</i></b>`,
  'comment': (l, r) => `${l} <!-- x -->${r}`,
  'template': (l, r) => `${l}<template><p>x</p></template> ${r}`,
  'svg': (l, r) => `${l} <svg><path d="M0 0"/></svg>${r}`,
  'script': (l, r) => `${l} <script>x</script>${r}`,
  'invisible characters': (l, r) => `${l}\u200b\u200e \u2060\u00ad${r}`,
};

/** The allowlist sentence "Bảo hành 1 năm." written with references, inline markup, invisibles, layout. */
export const ALLOWED_WARRANTY_FORMS = [
  'B&#7843;o h&agrave;nh 1 n&#259;m.',
  'B&#x1EA3;o h&#xE0;nh 1 n&#x103;m.',
  'Bảo h&agrave;nh&nbsp;1&#xA0;năm.',
  'Bả<span>o</span> h<b><i>à</i></b>nh 1 năm.',
  'Bảo\u200b hành\u00ad 1\u2060 năm.',
  'Bảo hành\n1 năm.',
  'Bảo hành\r\n  1 năm.',
  'Bảo hành<br>1 năm.',
  'Bảo hành<!-- c --> 1 năm.',
  'Bảo hành 1 năm.'.normalize('NFD'),
];
