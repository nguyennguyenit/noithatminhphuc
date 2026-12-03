// Claims the site cannot back up (template copy, demo items, unverified addresses and hours,
// stock wording) and supplier tokens. Shared by the source scan (tests/fabricated-content.test.mjs)
// and the static-output scan (tests/dist/dist-catalog.test.mjs).
// Acceptance: reports/fable-acceptance-dot2.md B10. Matching is case-insensitive on the NFKC form of
// the sentence units of the input (sentenceUnits, tests/helpers/sentence-units.mjs: HTML read by parse5;
// inline tags, line breaks, references and invisible characters never cut a sentence; attribute values
// are units of their own; plain-text blocks `{ text }` are never read as markup).
// Exception: a unit that, normalized, equals a sentence of tests/fixtures/policy-allowed-sentences.txt
// (facts the owner confirmed, e.g. "Bảo hành 1 năm.") is left out before matching. Nothing smaller
// than a whole unit is ever removed: "Không bảo hành 1 năm.", also as "Không\nbảo hành 1 năm." or
// "Không bảo hành <strong>1 năm.</strong>", is one unit, not the allowlist sentence, and is matched.
import { readFileSync } from 'node:fs';
import { normalizeText, sentenceUnits } from './sentence-units.mjs';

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

/**
 * Every fabricated phrase found in `input` (empty when clean). `input`: an HTML string, or an array of
 * blocks read separately, each an HTML string or `{ text }` for plain text (a JSON-LD string, a meta
 * value): see sentenceUnits. Units equal to an allowlist sentence are left out; the rest is matched
 * in NFKC form, so fullwidth or compatibility characters ("Ｂảo hành ５ năm", "２４/７") match too.
 * NFKC is for matching only: an allowlist sentence is exempt only in its NFC form.
 */
export function findFabricated(input) {
  const { text, attributes } = sentenceUnits(input);
  const kept = [...text, ...attributes].filter((u) => !APPROVED_UNITS.has(normalizeSentence(u)));
  const t = kept.join('\n').normalize('NFKC');
  return FABRICATED_PATTERNS.flatMap((re) => {
    const m = t.match(re);
    return m ? [m[0]] : [];
  });
}
