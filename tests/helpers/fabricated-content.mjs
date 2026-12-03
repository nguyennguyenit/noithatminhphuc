// Claims the site cannot back up (template copy, demo items, unverified addresses and hours,
// stock wording) and supplier tokens. Shared by the source scan (tests/fabricated-content.test.mjs)
// and the static-output scan (tests/dist/dist-catalog.test.mjs).
// Acceptance: reports/fable-acceptance-dot2.md B10. Matching is case-insensitive on NFC text with
// collapsed whitespace, after the input (text or HTML) is normalized and cut into sentence units by
// sentenceUnits (tests/helpers/sentence-units.mjs: tags, line breaks and entities never cut a
// sentence; attribute values are units of their own).
// Exception: a unit that, normalized, equals a sentence of tests/fixtures/policy-allowed-sentences.txt
// (facts the owner confirmed, e.g. "Bảo hành 1 năm.") is left out before matching. Nothing smaller
// than a whole unit is ever removed: "Không bảo hành 1 năm.", also as "Không\nbảo hành 1 năm." or
// "Không bảo hành <strong>1 năm.</strong>", is one unit, not the allowlist sentence, and is matched.
import { readFileSync } from 'node:fs';
import { sentenceUnits } from './sentence-units.mjs';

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

// The cut used before sentenceUnits existed: at a line break, a tag bracket, an attribute value's
// quotes, whitespace after . ! ?. It lets "Không" and the allowlist sentence after it fall into two
// units; kept only behind `normalize: false`, so a test can show sentenceUnits is what closes that.
const SENTENCE_BOUNDARY = /(\n|<|>|=\s*"|"(?=[\s/>]|$)|(?<=[.!?])\s+)/u;
const unnormalizedKept = (text) =>
  text.normalize('NFC').split(SENTENCE_BOUNDARY)
    // Even indexes are units, odd ones the captured separators.
    .map((part, i) => (i % 2 === 0 && APPROVED_UNITS.has(normalizeSentence(part)) ? ' ' : part))
    .join('');

/**
 * Every fabricated phrase found in `input` (empty when clean). `input`: text or HTML, or an array of
 * such strings read as separate blocks (sentenceUnits). `normalize: false` switches back to the old
 * cut (SENTENCE_BOUNDARY), for tests only.
 */
export function findFabricated(input, { normalize = true } = {}) {
  let kept;
  if (normalize) {
    const { text, attributes } = sentenceUnits(input);
    kept = [...text, ...attributes].filter((u) => !APPROVED_UNITS.has(normalizeSentence(u))).join('\n');
  } else {
    kept = unnormalizedKept(typeof input === 'string' ? input : input.join('\n'));
  }
  const t = normalizeText(kept);
  return FABRICATED_PATTERNS.flatMap((re) => {
    const m = t.match(re);
    return m ? [m[0]] : [];
  });
}
