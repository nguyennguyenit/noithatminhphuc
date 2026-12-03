// Claims the site cannot back up (template copy, demo items, unverified addresses and hours,
// stock wording) and supplier tokens. Shared by the source scan (tests/fabricated-content.test.mjs)
// and the static-output scan (tests/dist/dist-catalog.test.mjs). Acceptance: reports/fable-acceptance-dot2.md B10.
//
// Reading: the sentence units of the input with their metadata (sentenceUnitContexts,
// tests/helpers/sentence-units.mjs: HTML read by parse5; inline tags, line breaks, references and
// invisible characters never cut a unit, block elements and . ! ? … do; attribute values are units of
// their own; plain-text blocks `{ text }` are never read as markup).
//
// Two separate roles:
//  1. Matching. Every unit (text and attribute values, in that order) is joined with one space, the
//     result taken to NFKC and every run of whitespace made one space; FABRICATED_PATTERNS run
//     case-insensitively on that. So a claim cut by a block boundary ("<p>Miễn</p><p>phí</p>",
//     "<td>Gỗ</td><td>thật</td>") reads "Miễn phí" and is caught: a pattern with a fixed space
//     matches across any unit boundary. Attribute units are separated from text the same way. The
//     attribute values read in place (img/area alt, input value and placeholder: sentence-units rule 6)
//     are also in the text where the element stands ("<p><input value="Miễn" readonly> phí</p>").
//     An author's U+FFFC is a space (normalizeText), so "Miễn\uFFFCphí" reads "Miễn phí".
//  2. Exemption. A unit that, normalized (normalizeSentence), equals a sentence of
//     tests/fixtures/policy-allowed-sentences.txt (facts the owner confirmed, e.g. "Bảo hành 1 năm.")
//     is replaced, before matching, by PLACEHOLDER (U+0000: normalizeText turns every control
//     character into a space, so no unit holds it; matched by no pattern), never deleted, so the
//     units on its two sides are never read as one run of words. Nothing smaller than a whole unit
//     is exempt: "Không bảo hành 1 năm.",
//     also as "Không\nbảo hành 1 năm." or "Không bảo hành <strong>1 năm.</strong>", is one unit.
//     A unit is exempt only when the whole sentence is the allowlist sentence: a neighbouring unit
//     (the one before or after it in the same context) that comes from another segment (a block
//     boundary lies between them) and is an unfinished fragment continues it, and the allowlist unit
//     is not exempt. Unfinished: it does not end with . ! ? … (closing quotes or brackets after them
//     allowed), is not an allowlist sentence itself and is not one of the known structural strings
//     of the policy routes (STRUCTURAL_STRINGS: each route's name, its title "<name> | <site name>",
//     the Zalo line, tests/helpers/policy-routes.mjs). A heading gets no other pass: "<h2>Không</h2>",
//     "<th>Không</th>", "<summary>Không</summary>" next to the allowlist sentence take the exemption
//     away like "<p>Không</p>". So
//     "<p>Không</p><p>Bảo hành 1 năm.</p>", "<td>Chưa</td><td>Bảo hành 1 năm.</td>" and
//     "<p>Bảo hành 1 năm.</p><p>không</p>" are caught. Inside one segment a cut is made only after the
//     author's own . ! ? …, so a unit there is never continued by its neighbour ("Bảo hành 1 năm. 2 < 3").
//
// Limits that remain (by design, nothing reads meaning or keeps a list of negation words):
//  - Any unfinished fragment next to the allowlist sentence takes the exemption away, whatever it
//    says: a heading, label or list item that is not a structural string ("<h2>Chi tiết</h2>",
//    "<li>Gỗ cao su</li>", "<td>Bảo hành</td>") is reported like "<li>Không</li>". Stricter is safe.
//  - False positives for valid copy: a short label, or an intro line ending in a colon, right
//    before the allowlist sentence ("<p>Chính sách của shop:</p><ul><li>Bảo hành 1 năm.</li></ul>").
//    Fix the copy: end the label with a full stop, or put it in the same block as the sentence. An
//    icon with a descriptive alt in a block of its own counts as such a label; alt="" adds nothing.
//  - "Bảo hành 1 năm…" or "Bảo hành 1 năm。" is another sentence than the allowlist one (only "." is
//    dropped before comparing) and is reported.
//  - Each attribute value and each array block is its own context: an allowlist sentence in one
//    attribute value (a meta description) is never continued by another value or block.
//  - The gate reads text, it does not lay out a page. Text hidden by `hidden`, CSS, <noscript> when
//    JavaScript is on, <rp>, or light DOM a shadow root shows in another order (or not at all) is read
//    as visible text in document order. That mostly catches more, but a hidden "." can make an
//    unfinished fragment look finished ("<p>Không<span hidden>.</span></p><p>Bảo hành 1 năm.</p>").
//  - Bidi reordering (<bdo dir=rtl>, U+202E) is read in logical order, not as displayed.
//  - CSS `content:` (::before/::after in a <style>) is not read.
import { readFileSync } from 'node:fs';
import { POLICY_ROUTES, structuralStrings } from './policy-routes.mjs';
import { normalizeText, sentenceUnitContexts } from './sentence-units.mjs';

export const FABRICATED_PATTERNS = [
  /bảo hành\s*\d+\s*năm/iu,
  /trọn đời/iu,
  /miễn phí/iu,
  /gỗ (thật|tự nhiên)/iu,
  /\d+\s*năm kinh nghiệm/iu,
  /24\s*\/\s*7/iu,
  /bắc âu|scandinav/iu,
  /hàng nghìn khách|khách hàng (đã )?(tin tưởng|hài lòng)|đánh giá từ khách hàng/iu,
  /toàn quốc/iu,
  /lắp đặt tận nơi/iu,
  /chuyên gia/iu,
  // `(?![-\w])`: the Tailwind palette is named walnut (text-walnut-700), the demo product was not.
  /Eames|Coffee Oak|Nordic|Walnut(?![-\w])/iu,
  /Van Phuc City|Hiệp Bình Phước|Vĩnh Lộc B|Đông Anh|Bình Chánh/iu,
  /8:00|21:00|T2 - CN/iu,
  /hết hàng|còn hàng|tồn kho/iu,
  /Sao chép/iu,
  /caming/iu,
];

const DASHES = '\\u2010-\\u2015\\u2212';

/** Policy sentences the owner confirmed, as written in tests/fixtures/policy-allowed-sentences.txt. */
export const POLICY_ALLOWED_SENTENCES = readFileSync(new URL('../fixtures/policy-allowed-sentences.txt', import.meta.url), 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#'));

/**
 * Comparison form of a sentence: normalizeText (NFC, invisible characters dropped, spacing collapsed),
 * every dash as "-", trailing full stops dropped, lower case. Only "." is dropped: "Bảo hành 1 năm?" or
 * "Bảo hành 1 năm!" is a different statement from the allowlist sentence and is not exempt.
 */
export const normalizeSentence = (s) =>
  normalizeText(s)
    .replace(new RegExp(`[${DASHES}]`, 'gu'), '-')
    .replace(/[\s.]+$/u, '')
    .toLowerCase();

const APPROVED_UNITS = new Set(POLICY_ALLOWED_SENTENCES.map(normalizeSentence));

/** Structural strings of every policy route (headings and title lines a policy page shows). */
const STRUCTURAL_STRINGS = new Set(Object.values(POLICY_ROUTES).flatMap(structuralStrings).map(normalizeSentence));

/** What an exempt unit is replaced by before matching: not whitespace, in no unit, matched by no pattern. */
export const PLACEHOLDER = '\u0000';
const FINISHED = /[.!?\u2026][\p{Pe}\p{Pf}"']*$/u;
const approved = (u) => APPROVED_UNITS.has(normalizeSentence(u.text));
const complete = (u) => FINISHED.test(u.text) || approved(u) || STRUCTURAL_STRINGS.has(normalizeSentence(u.text));
/** Unit `i` of a context is exempt: an allowlist sentence no fragment of another segment continues. */
const exempt = (units, i) =>
  approved(units[i]) && [units[i - 1], units[i + 1]].every((n) => !n || n.segment === units[i].segment || complete(n));

/** The text the patterns run on (role 1 at the top of the file). */
export function scannedText(input) {
  const { text, attributes } = sentenceUnitContexts(input);
  return [...text, ...attributes]
    .flatMap((units) => units.map((u, i) => (exempt(units, i) ? PLACEHOLDER : u.text)))
    .join(' ')
    .normalize('NFKC')
    .replace(/\s+/gu, ' ');
}

/**
 * Every fabricated phrase found in `input` (empty when clean). `input`: an HTML string, or an array of
 * blocks read separately, each an HTML string or `{ text }` for plain text (a JSON-LD string, a meta
 * value): see sentenceUnits. Matched in NFKC form, so fullwidth or compatibility characters
 * ("Ｂảo hành ５ năm", "２４/７") match too. NFKC is for matching only: an allowlist sentence is
 * exempt only in its NFC form.
 */
export function findFabricated(input) {
  const t = scannedText(input);
  return FABRICATED_PATTERNS.flatMap((re) => {
    const m = t.match(re);
    return m ? [m[0]] : [];
  });
}
