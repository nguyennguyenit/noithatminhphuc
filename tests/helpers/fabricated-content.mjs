// Claims the site cannot back up (template copy, demo items, unverified addresses and hours,
// stock wording) and supplier tokens. Shared by the source scan (tests/fabricated-content.test.mjs)
// and the static-output scan (tests/dist/dist-catalog.test.mjs).
// Acceptance: reports/fable-acceptance-dot2.md B10. Matching is case-insensitive on NFC text with
// collapsed whitespace; run it on visible text, not raw HTML (CSS classes and SVG paths).
// Exception: a whole sentence of tests/fixtures/policy-allowed-sentences.txt (facts the owner
// confirmed, e.g. "Bảo hành 1 năm.") is removed before matching; any other wording still matches.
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

// One regex per approved sentence (any case, dash or whitespace), bounded so only the whole
// sentence goes: "Bảo hành 1 năm." does, "bảo hành 1 năm rưỡi" and "bảo hành 1 năm, ..." do not.
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const APPROVED_SENTENCES = POLICY_ALLOWED_SENTENCES.map(normalizeSentence).map((s) => new RegExp(
  `(?<![\\p{L}\\p{N}])${escapeRegex(s).replace(/-/g, `[-${DASHES}]`).replace(/ /g, '\\s+')}(?=\\s*(?:[.!?<"'|]|$))`,
  'giu',
));

/** Every fabricated phrase found in `text` (empty when clean). */
export function findFabricated(text) {
  const t = APPROVED_SENTENCES.reduce((acc, re) => acc.replace(re, ' '), normalizeText(text));
  return FABRICATED_PATTERNS.flatMap((re) => {
    const m = t.match(re);
    return m ? [m[0]] : [];
  });
}
