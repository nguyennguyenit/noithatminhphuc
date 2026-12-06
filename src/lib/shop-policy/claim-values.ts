// Values written in shop policy claims (src/data/shop-policy.json) and in any text compared with
// them: quantities ("N năm", "N tháng", "N tuần", "N ngày", "N giờ", in digits or words), clock times
// or open-close ranges in any notation (9h, 9g, 9 giờ, 9:00, 09:00, 9h00, 9am / 5pm, 9 giờ sáng / 5
// giờ chiều, joined right away by –, -, —, ~, "đến", "tới"), percentages and sums of money. Used by
// the blog content gate (src/lib/blog/policy-claims.ts) and by tests/helpers/policy-claim-needles.mjs,
// which scans src/ for claim values written outside the JSON (so no example here may equal a claim
// value) and also pairs two marked values close together (`nearby`: `opens: '09:00', closes:
// '17:00'`). Every function takes text already passed through `normalize`.
//
// The units are the one hand-written list of the gate: they say which numbers are the kind a policy
// states (a period, an hour, a share, a sum), so a number with another unit (120 cm, 25 mm, inox 304,
// 4 ghế) is never compared with the data. They cannot be derived from the claims: no claim carries a
// percentage or a sum, yet "Đặt cọc 30%." states a policy the data does not have.

/** NFC, lower case, every whitespace run (no-break and zero-width spaces included) as one space. */
export const normalize = (text: string): string =>
  text.normalize('NFC').replace(/[\u00a0\u2000-\u200b\u202f\u2060\ufeff]/gu, ' ').replace(/\s+/gu, ' ').toLowerCase();

const NUMBER_WORDS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];
const UNITS = ['năm', 'tháng', 'tuần', 'ngày', 'giờ'];
const NOT_WORD_BEFORE = '(?<![\\p{L}\\p{N}])';
const NOT_WORD_AFTER = '(?![\\p{L}\\p{N}])';
const QUANTITY = new RegExp(`${NOT_WORD_BEFORE}(\\d+|${NUMBER_WORDS.join('|')})\\s*(${UNITS.join('|')})${NOT_WORD_AFTER}`, 'gu');
// A clock value: hour, then an optional unit (":mm", ".mm", or "h" / "g" glued to the hour, or
// "giờ", each with optional minutes) and an optional part of the day. The hour may not continue a
// number, a word, a decimal or a time. A spaced "8 h" is not a time: Tailwind writes "gap-8 h-20".
const TIME = /(?<![\p{L}\p{N}.:,])(\d{1,2})(?:(\s*:\s*|\.)(\d{2})|(\s*giờ\s*|h|g)(\d{2})?)?(?:\s*(am|pm|sáng|chiều|tối))?(?![\p{L}\p{N}])/gu;
const RANGE_JOIN = /^\s*(?:[-–—~]|->|đến|tới|to)\s*$/u;
const PAIR_MAX_GAP = 40;
// A share ("30%", "12,5 %") and a sum of money ("500.000đ", "88.000 đồng", "1,5 triệu", "500k").
const PERCENT = /(?<![\p{L}\p{N}.,])(\d+(?:[.,]\d+)?)\s*%/gu;
const MONEY = /(?<![\p{L}\p{N}.,])(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(đồng|vnđ|vnd|đ|k|nghìn|ngàn|triệu|tr|tỷ)(?![\p{L}\p{N}])/gu;
const MONEY_FACTOR: Record<string, number> = { k: 1e3, nghìn: 1e3, ngàn: 1e3, triệu: 1e6, tr: 1e6, tỷ: 1e9 };

export interface Span { start: number; end: number }
export interface Quantity { n: number; unit: string }
export interface TimeToken extends Span { minutes: number; marked: boolean }
export interface TimeRange extends Span { open: number; close: number }
/** A percentage (`unit` "%") or a sum of money in đồng (`unit` "đồng"). */
export interface Amount extends Span { n: number; unit: '%' | 'đồng' }

const numberValue = (token: string) => (/^\d+$/u.test(token) ? Number(token) : NUMBER_WORDS.indexOf(token));

/** Clock values of `text`, with their place and whether a unit marks them as times. */
export function timeTokens(text: string): TimeToken[] {
  return [...text.matchAll(TIME)].flatMap((m) => {
    let hour = Number(m[1]);
    const minute = Number(m[3] ?? m[5] ?? 0);
    const part = m[6];
    if (part === 'pm' || part === 'chiều' || part === 'tối') hour = hour < 12 ? hour + 12 : hour;
    if (part === 'am' && hour === 12) hour = 0;
    if (hour > 24 || minute > 59) return [];
    return [{ start: m.index, end: m.index + m[0].length, minutes: hour * 60 + minute, marked: Boolean(m[2] || m[4] || part) }];
  });
}

/**
 * Open-close pairs of consecutive clock values joined right away by a range sign or word ("9h–17h",
 * "9 giờ đến 17 giờ"); nothing else may stand between them, so "9h, đóng cửa trước 17h" is two
 * hours, not a range. `nearby` also pairs two marked values at most PAIR_MAX_GAP characters apart
 * whatever lies between: a scan of source code, where the hours sit in two fields, uses it; the
 * blog gate does not, since the words between would be dropped from the comparison.
 */
export function timeRanges(text: string, { nearby = false }: { nearby?: boolean } = {}): TimeRange[] {
  const tokens = timeTokens(text);
  const ranges: TimeRange[] = [];
  for (let i = 0; i + 1 < tokens.length; i++) {
    const [a, b] = [tokens[i], tokens[i + 1]];
    const gap = text.slice(a.end, b.start);
    const joined = RANGE_JOIN.test(gap) && (a.marked || b.marked);
    const near = nearby && a.marked && b.marked && gap.length <= PAIR_MAX_GAP;
    if (joined || near) ranges.push({ open: a.minutes, close: b.minutes, start: a.start, end: b.end });
  }
  return ranges;
}

/** Quantities of `text`: every written form of the same amount. */
export function quantities(text: string): (Quantity & Span)[] {
  return [...text.matchAll(QUANTITY)].flatMap((m) => {
    const n = numberValue(m[1]);
    return n < 0 ? [] : [{ n, unit: m[2], start: m.index, end: m.index + m[0].length }];
  });
}

/** The same amount in each unit it converts to exactly. */
function equivalents({ n, unit }: Quantity): Quantity[] {
  const out = [{ n, unit }];
  if (unit === 'năm') out.push({ n: n * 12, unit: 'tháng' });
  if (unit === 'tháng' && n % 12 === 0) out.push({ n: n / 12, unit: 'năm' });
  if (unit === 'tuần') out.push({ n: n * 7, unit: 'ngày' });
  if (unit === 'ngày' && n % 7 === 0) out.push({ n: n / 7, unit: 'tuần' });
  return out;
}

/** Whether two quantities are the same amount ("hai năm" and "24 tháng" are). */
export const sameAmount = (a: Quantity, b: Quantity): boolean => equivalents(a).some((e) => e.n === b.n && e.unit === b.unit);

/** Percentages and sums of money of `text`; a sum in đồng whatever its unit ("1,5 triệu" is 1500000). */
export function amounts(text: string): Amount[] {
  const out: Amount[] = [];
  for (const m of text.matchAll(PERCENT)) out.push({ n: Number(m[1].replace(',', '.')), unit: '%', start: m.index, end: m.index + m[0].length });
  for (const m of text.matchAll(MONEY)) {
    const factor = MONEY_FACTOR[m[2]] ?? 1;
    // "500.000" groups thousands; a single short group after a separator ("1,5 triệu") is a decimal.
    const grouped = /^\d{1,3}(?:[.,]\d{3})+$/u.test(m[1]) && (factor === 1 || /[.,]\d{3}[.,]/u.test(m[1]));
    const n = grouped ? Number(m[1].replace(/[.,]/gu, '')) : Number(m[1].replace(',', '.'));
    out.push({ n: n * factor, unit: 'đồng', start: m.index, end: m.index + m[0].length });
  }
  return out;
}
