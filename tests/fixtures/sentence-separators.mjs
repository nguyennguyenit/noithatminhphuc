// Ways to put markup, layout or an invisible character between a qualifier ("Không") and the sentence
// after it, for the property tests of the copy gates (tests/fabricated-content.test.mjs,
// tests/policy-guard.test.mjs). None of them is a sentence boundary: the qualifier and the sentence
// must end up in one unit, so an allowlist sentence never passes with a qualifier in front of it.
// Real block boundaries (<p>, <div>, <li>) are left out on purpose: they cut by design (see
// BLOCK_SEPARATORS and the tests that use it).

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

/** Block elements between the prefix and the sentence: a boundary by design, not a leak. */
export const BLOCK_SEPARATORS = {
  '<p>': (p, s) => `${p}<p>${s}</p>`,
  '<div>': (p, s) => `<div>${p}</div><div>${s}</div>`,
  '<li>': (p, s) => `<ul><li>${p}</li><li>${s}</li></ul>`,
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
