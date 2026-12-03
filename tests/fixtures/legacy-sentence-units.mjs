// FROZEN REFERENCE, TESTS ONLY. A known-leaky copy of the copy gate as it was at 1e14716e
// (tests/helpers/sentence-units.mjs verbatim, plus the findFabricated of tests/helpers/fabricated-content.mjs
// and the copyUnits of tests/helpers/policy-checker.mjs at that commit, cut to the minimum). It
// handles HTML and character references by hand (regexes, an entity table, a U+E000 sentinel) and
// is KNOWN TO LEAK: tests/legacy-leaks.test.mjs runs every leak reported against it to show each one
// passes here and is caught by the parse5-based gate. Never import it from tests/helpers or from
// any gate: it exists only so the "fix switched off -> red" proof has something real to run.
// At the end: the findFabricated of ae75f8a (legacyNewlineFindFabricated), on the current parse5
// sentenceUnits, which joined the kept units with "\n" and left out exempt units.
import { readFileSync } from 'node:fs';
import { normalizeText as currentNormalizeText, sentenceUnits as currentSentenceUnits } from '../helpers/sentence-units.mjs';


const BLOCK = '\u{E000}'; // private-use: not whitespace, never in copy, survives rule 6

/** Elements whose start or end tag is a block boundary (rule 3). Every other tag is inline. */
const BLOCK_TAGS = new Set([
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
const decodeEntities = (s) =>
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
function sentenceUnits(input) {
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

// ---- findFabricated at 1e14716e (patterns frozen as they were).
const FABRICATED_PATTERNS = [
  /bảo hành\s*\d+\s*năm/iu, /trọn đời/iu, /miễn phí/iu, /gỗ (thật|tự nhiên)/iu, /\d+\s*năm kinh nghiệm/iu, /24\s*\/\s*7/iu,
  /bắc âu|scandinav/iu, /hàng nghìn khách|khách hàng (đã )?(tin tưởng|hài lòng)|đánh giá từ khách hàng/iu, /toàn quốc/iu,
  /lắp đặt tận nơi/iu, /chuyên gia/iu, /Eames|Coffee Oak|Nordic|Walnut(?![-\w])/iu,
  /Van Phuc City|Hiệp Bình Phước|Vĩnh Lộc B|Đông Anh|Bình Chánh/iu, /8:00|21:00|T2 - CN/iu, /hết hàng|còn hàng|tồn kho/iu,
  /Sao chép/iu, /caming/iu,
];
const normalizeText = (text) => text.normalize('NFC').replace(/\s+/g, ' ');
const normalizeSentence = (s) =>
  s.normalize('NFC').replace(/[\u200b-\u200d\ufeff\u00ad]/g, '').replace(/[\u2010-\u2015\u2212]/gu, '-')
    .replace(/\s+/g, ' ').trim().replace(/[\s.!?…,;:]+$/u, '').toLowerCase();
const APPROVED_UNITS = new Set(readFileSync(new URL('./policy-allowed-sentences.txt', import.meta.url), 'utf8')
  .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map(normalizeSentence));
const SENTENCE_BOUNDARY = /(\n|<|>|=\s*"|"(?=[\s/>]|$)|(?<=[.!?])\s+)/u;
const unnormalizedKept = (text) =>
  text.normalize('NFC').split(SENTENCE_BOUNDARY)
    .map((part, i) => (i % 2 === 0 && APPROVED_UNITS.has(normalizeSentence(part)) ? ' ' : part)).join('');

/** findFabricated at 1e14716e; `normalize: false` is the cut from before sentenceUnits (round 1 leaks). */
export function legacyFindFabricated(input, { normalize = true } = {}) {
  let kept;
  if (normalize) {
    const { text, attributes } = sentenceUnits(input);
    kept = [...text, ...attributes].filter((u) => !APPROVED_UNITS.has(normalizeSentence(u))).join('\n');
  } else {
    kept = unnormalizedKept(typeof input === 'string' ? input : input.join('\n'));
  }
  const t = normalizeText(kept);
  return FABRICATED_PATTERNS.flatMap((re) => { const m = t.match(re); return m ? [m[0]] : []; });
}

/** copyUnits of tests/helpers/policy-checker.mjs at 1e14716e: a meta / title / JSON-LD string read as HTML. */
export const legacyCopyUnits = (s) => {
  const { text, attributes } = sentenceUnits(s);
  return [...text, ...attributes];
};

/** sentenceUnits at 1e14716e. */
export { sentenceUnits as legacySentenceUnits };

// ---- findFabricated at ae75f8a, verbatim, on the current sentenceUnits (tests/helpers/sentence-units.mjs).
// FABRICATED_PATTERNS above are the same list as at ae75f8a. Known to leak: a claim cut by a block
// boundary ("<p>Miễn</p><p>phí</p>") is two units joined with "\n", where a pattern with a fixed space
// cannot match; a qualifier in its own block ("<p>Không</p><p>Bảo hành 1 năm.</p>") is kept while the
// allowlist sentence after it is left out.
const AE75_DASHES = '\\u2010-\\u2015\\u2212';
const ae75NormalizeSentence = (s) =>
  currentNormalizeText(s)
    .replace(new RegExp(`[${AE75_DASHES}]`, 'gu'), '-')
    .replace(/[\s.]+$/u, '')
    .toLowerCase();
const AE75_APPROVED_UNITS = new Set(readFileSync(new URL('./policy-allowed-sentences.txt', import.meta.url), 'utf8')
  .split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#')).map(ae75NormalizeSentence));

/** findFabricated at ae75f8a: kept units joined with "\n". */
export function legacyNewlineFindFabricated(input) {
  const { text, attributes } = currentSentenceUnits(input);
  const kept = [...text, ...attributes].filter((u) => !AE75_APPROVED_UNITS.has(ae75NormalizeSentence(u)));
  const t = kept.join('\n').normalize('NFKC');
  return FABRICATED_PATTERNS.flatMap((re) => {
    const m = t.match(re);
    return m ? [m[0]] : [];
  });
}
