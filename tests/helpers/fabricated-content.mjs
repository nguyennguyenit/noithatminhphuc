// The deny-list matcher of the blog content gate (src/lib/blog/content-gate.ts, loaded by
// src/lib/blog/load-posts.ts at build time). The site's own copy is guarded by the visible-copy
// ledger (tests/dist/copy-ledger.test.mjs), not by this list.
// Matching is case-insensitive on NFC text with collapsed whitespace; run it on visible text, not
// raw HTML (CSS classes and SVG paths).
//
// Two lists:
// - ANYWHERE_PATTERNS: wrong wherever they stand in a post (demo product names of the old template,
//   the office address the shop does not show, template hours, supplier tokens);
// - SHOP_VOICE_PATTERNS: promises and product claims the shop cannot back up ("miễn phí", "trọn
//   đời", "24/7", "gỗ tự nhiên", ...). The gate applies them only where a post speaks for the shop;
//   the same words as trade knowledge ("gỗ tự nhiên dễ cong vênh khi gặp ẩm", "phong cách Bắc Âu",
//   "nhiều nơi miễn phí giao nội thành") are not a claim of the shop.
// The two workshops' places (src/config/site.ts `workshops`) are store facts and are not listed.
//
// A claim the owner confirmed in src/data/shop-policy.json is not fabricated: its exact sentence is
// taken out of the text before matching, so "Bảo hành 1 năm." passes while "bảo hành 1 năm miễn phí"
// is still caught.
// "toàn quốc" is the confirmed nationwide delivery claim when a delivery or sales verb stands before
// it in the same clause (src/lib/shop-policy/nationwide-delivery.ts: "giao hàng toàn quốc", "bán và
// giao toàn quốc"); anywhere else it is caught ("Thương hiệu số 1 toàn quốc.", "bán chạy nhất toàn
// quốc": a count or a ranking after the verb is a boast, not a place). Every other pattern
// reads the whole text, so "Ship toàn quốc 24/7." and a delivery sentence with "miễn phí" are
// still caught.
// "miễn phí" is the confirmed free exchange claim when it is "đổi trả miễn phí" in a sentence that
// states the claim's condition (src/lib/shop-policy/free-defect-exchange.ts: "đổi trả miễn phí nếu
// hàng lỗi do Minh Phúc", "khác mô tả thì được đổi miễn phí"); any other "miễn phí" is caught,
// in the same sentence too ("tư vấn miễn phí", "giao hàng miễn phí", "đổi trả miễn phí" alone).
import { confirmedClaimTexts } from '../../src/lib/shop-policy/shop-policy.ts';
import { NATIONWIDE_DELIVERY } from '../../src/lib/shop-policy/nationwide-delivery.ts';
import { withoutFreeExchange } from '../../src/lib/shop-policy/free-defect-exchange.ts';

const NATIONWIDE = /toàn quốc/iu;
const FREE = /miễn phí/iu;

// A shop service word (warranty, exchange, return, refund) as a whole word: "đổi" not in "thay
// đổi" / "biến đổi" / "chuyển đổi" / "hoán đổi" / "trao đổi", "trả" not in "chi trả" / "trả lời",
// "hoàn" only before tiền / trả / lại / phí (not "hoàn toàn", "hoàn thiện").
const SHOP_SERVICE = String.raw`(?<![\p{L}\p{N}])(?:bảo hành|(?<!(?:thay|biến|chuyển|hoán|trao) )đổi|(?<!chi )trả(?! lời)|hoàn (?:tiền|trả|lại|phí))(?![\p{L}\p{N}])`;
// Characters of one sentence: none ends a sentence (". ! ? …" or ";" then a space or the end).
const SAME_SENTENCE = String.raw`(?:(?![.!?…;](?:\s|$))[^])*`;

/** Wrong wherever they stand in a post. */
export const ANYWHERE_PATTERNS = [
  /Coffee Oak/iu,
  /Van Phuc City|Hiệp Bình Phước/iu,
  /T2\s*-\s*CN/iu,
  /Sao chép/iu,
  /caming/iu,
];

/** Promises and product claims the shop cannot back up: caught where a post speaks for the shop. */
export const SHOP_VOICE_PATTERNS = [
  /bảo hành\s*5\s*năm/iu,
  /trọn đời/iu,
  // Same claim as "trọn đời", in other words, when the sentence is about a shop service ("Bảo hành
  // vĩnh viễn.", "Đổi trả vĩnh viễn."). A technical sentence ("nỉ và nút bám chặt vĩnh viễn",
  // "làm hỏng vĩnh viễn cấu trúc bề mặt") states no service and is not caught.
  new RegExp(`(?<=${SHOP_SERVICE}${SAME_SENTENCE})vĩnh viễn|vĩnh viễn(?=${SAME_SENTENCE}${SHOP_SERVICE})`, 'iu'),
  FREE,
  // The same promise in shop slang: the customer pays the delivery.
  /free\s*ship|miễn\s*ship|bao\s*ship/iu,
  /gỗ (thật|tự nhiên)/iu,
  /\d+\s*năm kinh nghiệm/iu,
  /24\s*\/\s*7/iu,
  /bắc âu|scandinav/iu,
  /hàng nghìn khách|khách hàng (đã )?(tin tưởng|hài lòng)|đánh giá từ khách hàng/iu,
  NATIONWIDE,
  /lắp đặt tận nơi/iu,
  /chuyên gia/iu,
  // `(?![-\w])`: the Tailwind palette is named walnut (text-walnut-700), the demo product was not.
  /Eames|Nordic|Walnut(?![-\w])/iu,
  // The Hà Nội workshop of src/config/site.ts is not in Đông Anh.
  /Đông Anh/iu,
  /hết hàng|còn hàng|tồn kho/iu,
];

/** Every pattern: what a sentence speaking for the shop may not hold. */
export const FABRICATED_PATTERNS = [...SHOP_VOICE_PATTERNS, ...ANYWHERE_PATTERNS];

export const normalizeText = (text) => text.normalize('NFC').replace(/\s+/g, ' ');

const CONFIRMED_CLAIMS = confirmedClaimTexts().map(normalizeText);

/** `text` with every confirmed claim sentence taken out (each occurrence becomes a space). */
export const withoutConfirmedClaims = (text) => CONFIRMED_CLAIMS.reduce((t, claim) => t.split(claim).join(' '), normalizeText(text));

/**
 * Every fabricated phrase found in `text` (empty when clean), confirmed claims excepted. `voice`
 * "shop" (the default) reads every pattern; "anywhere" only ANYWHERE_PATTERNS, for text that does
 * not speak for the shop.
 */
export function findFabricated(text, voice = 'shop') {
  const t = withoutConfirmedClaims(text);
  const outsideDelivery = t.replace(NATIONWIDE_DELIVERY, ' ');
  const outsideExchange = withoutFreeExchange(t);
  return (voice === 'anywhere' ? ANYWHERE_PATTERNS : FABRICATED_PATTERNS).flatMap((re) => {
    const m = (re === NATIONWIDE ? outsideDelivery : re === FREE ? outsideExchange : t).match(re);
    return m ? [m[0]] : [];
  });
}
