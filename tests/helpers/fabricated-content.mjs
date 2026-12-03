// Claims the site cannot back up (template copy, demo items, unverified addresses and hours,
// stock wording) and supplier tokens. Shared by the source scan (tests/fabricated-content.test.mjs)
// and the static-output scan (tests/dist/dist-catalog.test.mjs).
// Acceptance: reports/fable-acceptance-dot2.md B10. Matching is case-insensitive on NFC text with
// collapsed whitespace; run it on visible text, not raw HTML (CSS classes and SVG paths).
// Exception: a sentence unit (see SENTENCE_BOUNDARY) that, normalized, equals a sentence of
// tests/fixtures/policy-allowed-sentences.txt (facts the owner confirmed, e.g. "Bảo hành 1 năm.")
// is left out before matching. Nothing smaller than a whole unit is ever removed: "Không bảo hành
// 1 năm." is one unit, not the allowlist sentence, and is matched like any other text.
import { readFileSync } from 'node:fs';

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

export const normalizeText = (text) => text.normalize('NFC').replace(/\s+/g, ' ');

const DASHES = '\\u2010-\\u2015\\u2212';

/** Policy sentences the owner confirmed, as written in tests/fixtures/policy-allowed-sentences.txt. */
export const POLICY_ALLOWED_SENTENCES = readFileSync(new URL('../fixtures/policy-allowed-sentences.txt', import.meta.url), 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#'));

/**
 * Comparison form of a sentence: NFC, invisible characters dropped, whitespace collapsed, every
 * dash as "-", trailing punctuation dropped, lower case.
 */
export const normalizeSentence = (s) =>
  s.normalize('NFC')
    .replace(/[\u200b-\u200d\ufeff\u00ad]/g, '')
    .replace(new RegExp(`[${DASHES}]`, 'gu'), '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s.!?…,;:]+$/u, '')
    .toLowerCase();

const APPROVED_UNITS = new Set(POLICY_ALLOWED_SENTENCES.map(normalizeSentence));

// Where a sentence unit ends: a line break, a tag bracket, an attribute value's quotes (`="` and a
// closing `"` before whitespace, `/`, `>` or the end), whitespace after . ! ?. Captured, so the
// separators stay in place and the text around a unit is matched unchanged.
const SENTENCE_BOUNDARY = /(\n|<|>|=\s*"|"(?=[\s/>]|$)|(?<=[.!?])\s+)/u;

/** Every fabricated phrase found in `text` (empty when clean). */
export function findFabricated(text) {
  const kept = text.normalize('NFC').split(SENTENCE_BOUNDARY)
    // Even indexes are units, odd ones the captured separators.
    .map((part, i) => (i % 2 === 0 && APPROVED_UNITS.has(normalizeSentence(part)) ? ' ' : part))
    .join('');
  const t = normalizeText(kept);
  return FABRICATED_PATTERNS.flatMap((re) => {
    const m = t.match(re);
    return m ? [m[0]] : [];
  });
}
