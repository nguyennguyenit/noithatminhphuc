// Every number of a policy kind in a text, read as one token: an amount and a canonical unit. Used by
// claim-values.ts (quantities, shares and sums of the shop policy data and of any text compared with
// it) and through it by the blog content gate (src/lib/blog/policy-claims.ts). Takes text already
// passed through claim-values.ts `normalize` (NFC, lower case, one space per whitespace run).
//
// Numbers: digits ("3", "250"), digits with a thousands separator ("250.000", "2,500,000") or a
// decimal one ("2,5"), and numbers written in words ("ba", "mười hai", "hai mươi mốt", "ba mươi
// lăm", "sáu trăm", "hai trăm linh năm"). Units, each with its canonical unit:
//   giờ, h (above 24: "36h", "36 h"; up to 24 "Nh" / "N h" is a clock time, read by claim-values.ts) → giờ
//   ngày, tuần, tháng, năm                                                     → itself
//   %, phần trăm                                                               → %
//   ₫, đ, đồng, vnđ, vnd (×1), k, nghìn, ngàn (×1 000), tr, triệu (×1 000 000), tỷ → đồng
//   km                                                                         → km
// A space between a digit number and its unit reads the same as none ("48 h", "500.000 ₫", "30 %",
// "5 km"), except a spaced "h" with "-" right after it: CSS ("gap-8 h-20"), not an hour.
// A number in words takes only a unit written as a word ("ba phần trăm", "năm trăm nghìn"), never
// "h", "k", "tr", "đ", "%" or "₫". A number with a thousands separator and no unit ("250.000.") is a
// sum in đồng, unless a length or weight unit follows it ("1.200 mm"). Any other number (25 mm,
// inox 304, 4 ghế, a bare "250") is no token: its unit is not one a policy states.
//
// The units and the length/weight units are hand-written: they say which numbers are the kind a
// policy states (a period, an hour, a share, a sum, a distance). They cannot be derived from the
// claims: the data writes no share, sum or distance, yet "Đặt cọc 30%." states a policy it does not have.
import type { Span } from './claim-values.ts';

export type NumberUnit = 'giờ' | 'ngày' | 'tuần' | 'tháng' | 'năm' | '%' | 'đồng' | 'km';

export interface NumberToken extends Span {
  n: number;
  unit: NumberUnit;
}

/** Digits of a number word; "mốt", "tư", "lăm" only stand after "mươi" / "mười" (see wordsNumber). */
const DIGIT_WORDS: Record<string, number> = {
  không: 0, một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mốt: 1, tư: 4, lăm: 5,
};
const NUMBER_WORDS = [...Object.keys(DIGIT_WORDS), 'mười', 'mươi', 'trăm', 'linh', 'lẻ'];

/** Written unit → canonical unit and factor. */
const UNITS: Record<string, [NumberUnit, number]> = {
  giờ: ['giờ', 1], h: ['giờ', 1],
  ngày: ['ngày', 1], tuần: ['tuần', 1], tháng: ['tháng', 1], năm: ['năm', 1],
  '%': ['%', 1], 'phần trăm': ['%', 1],
  '₫': ['đồng', 1], đ: ['đồng', 1], đồng: ['đồng', 1], vnđ: ['đồng', 1], vnd: ['đồng', 1],
  k: ['đồng', 1e3], nghìn: ['đồng', 1e3], ngàn: ['đồng', 1e3], tr: ['đồng', 1e6], triệu: ['đồng', 1e6], tỷ: ['đồng', 1e9],
  km: ['km', 1],
};
const WORD_UNITS = ['giờ', 'ngày', 'tuần', 'tháng', 'năm', 'phần trăm', 'đồng', 'nghìn', 'ngàn', 'triệu', 'tỷ', 'km'];
/** Longest first, so "phần trăm" is tried before a shorter unit and "tr" after "triệu". */
const byLength = (units: string[]) => [...units].sort((a, b) => b.length - a.length).map((u) => u.replaceAll(' ', '\\s')).join('|');

const NOT_WORD_BEFORE = '(?<![\\p{L}\\p{N}.,])';
const NOT_WORD_AFTER = '(?![\\p{L}\\p{N}])';
const DIGITS = String.raw`\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?`;
const DIGIT_NUMBER = new RegExp(`${NOT_WORD_BEFORE}(${DIGITS})(\\s*)(${byLength(Object.keys(UNITS))})${NOT_WORD_AFTER}`, 'gu');
const WORD = `(?:${NUMBER_WORDS.join('|')})`;
const WORD_NUMBER = new RegExp(`(?<![\\p{L}\\p{N}])(${WORD}(?:\\s${WORD})*)\\s(${byLength(WORD_UNITS)})${NOT_WORD_AFTER}`, 'gu');
/** A number with a thousands separator, not continued by a digit, a letter or another group. */
const GROUPED = /(?<![\p{L}\p{N}.,])\d{1,3}(?:[.,]\d{3})+(?![\p{L}\p{N}]|[.,]\d)/gu;
/** Length and weight units after a grouped number: not a sum of money. */
const MEASURE_AFTER = /^\s?(?:mm|cm|dm|m|mét|kg|g|gam|ml|l|lít)(?![\p{L}\p{N}])/u;

/** The value of digits: "250.000" and "2,500,000" group thousands; "2,5" is a decimal. Thousands groups are read as such only for a unit with no factor or when there are two groups or more ("1,500 triệu" stays a decimal). */
export function digitsNumber(written: string, factor = 1): number {
  const grouped = /^\d{1,3}(?:[.,]\d{3})+$/u.test(written) && (factor === 1 || /[.,]\d{3}[.,]/u.test(written));
  return grouped ? Number(written.replace(/[.,]/gu, '')) : Number(written.replace(',', '.'));
}

/** The value of a number in words ("hai mươi mốt" is 21, "sáu trăm linh năm" is 605); NaN when the words are not one number. */
export function wordsNumber(words: readonly string[]): number {
  const digit = (w: string | undefined, loose = false) => (w !== undefined && w in DIGIT_WORDS && (loose || !['mốt', 'tư', 'lăm'].includes(w)) ? DIGIT_WORDS[w] : undefined);
  let i = 0;
  let n = 0;
  const hundreds = digit(words[0]);
  if (hundreds !== undefined && words[1] === 'trăm') {
    n = hundreds * 100;
    i = 2;
    if (words[i] === 'linh' || words[i] === 'lẻ') {
      const unit = digit(words[i + 1]);
      return unit !== undefined && i + 2 === words.length ? n + unit : NaN;
    }
  }
  let tens = false;
  if (words[i] === 'mười') {
    n += 10;
    i += 1;
    tens = true;
  } else if (digit(words[i]) !== undefined && words[i + 1] === 'mươi') {
    n += digit(words[i])! * 10;
    i += 2;
    tens = true;
  }
  // After "mười" a 5 is "lăm"; after "mươi" a 1 is "mốt", a 4 may be "tư", a 5 is "lăm".
  const unit = digit(words[i], tens);
  if (unit !== undefined && !(tens && unit === 0)) {
    n += unit;
    i += 1;
  }
  return i > 0 && i === words.length ? n : NaN;
}

/** Every policy-kind number of normalized `text`, in text order (see the header). */
export function numberTokens(text: string): NumberToken[] {
  const out: NumberToken[] = [];
  for (const m of text.matchAll(DIGIT_NUMBER)) {
    const written = m[3].replace(/\s/gu, ' ');
    const [unit, factor] = UNITS[written];
    const n = digitsNumber(m[1], factor) * factor;
    // Up to 24, "Nh" / "N h" is a clock time (claim-values.ts); a spaced "h" before "-" is CSS ("gap-8 h-20").
    if (written === 'h' && (n <= 24 || (m[2] !== '' && text[m.index + m[0].length] === '-'))) continue;
    out.push({ n, unit, start: m.index, end: m.index + m[0].length });
  }
  for (const m of text.matchAll(WORD_NUMBER)) {
    const [unit, factor] = UNITS[m[2].replace(/\s/gu, ' ')];
    const n = wordsNumber(m[1].split(' '));
    if (!Number.isNaN(n)) out.push({ n: n * factor, unit, start: m.index, end: m.index + m[0].length });
  }
  for (const m of text.matchAll(GROUPED)) {
    const span = { start: m.index, end: m.index + m[0].length };
    const taken = out.some((t) => span.start < t.end && t.start < span.end);
    if (!taken && !MEASURE_AFTER.test(text.slice(span.end))) out.push({ n: digitsNumber(m[0]), unit: 'đồng', ...span });
  }
  return out.sort((a, b) => a.start - b.start);
}
