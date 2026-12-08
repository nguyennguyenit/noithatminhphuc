// Gỡ cùng content-gate ở PR-4: the only caller left is the blog content gate
// (src/lib/blog/content-gate.ts, loaded by src/lib/blog/load-posts.ts at build time). The site's
// copy is guarded by the visible-copy ledger (tests/dist/copy-ledger.test.mjs), not by this list.
// Claims the site cannot back up (template copy, demo items, unverified addresses and hours,
// stock wording) and supplier tokens.
// Acceptance: reports/fable-acceptance-dot2.md B10. Matching is case-insensitive on NFC text with
// collapsed whitespace; run it on visible text, not raw HTML (CSS classes and SVG paths).
// A claim the owner confirmed in src/data/shop-policy.json is not fabricated: its exact sentence is
// taken out of the text before matching, so "Bảo hành 1 năm." passes while "Bảo hành 2 năm." or
// "bảo hành 1 năm miễn phí" is still caught.
// The nationwide delivery claim may also be worded "ship toàn quốc", "vận chuyển hàng toàn quốc":
// "toàn quốc" right after a delivery verb (src/lib/shop-policy/nationwide-delivery.ts) is not caught,
// "toàn quốc" anywhere else is ("Thương hiệu số 1 toàn quốc."). Every other pattern reads the whole
// text, so "Ship toàn quốc 24/7." and a delivery sentence with "miễn phí" are still caught.
import { confirmedClaimTexts } from '../../src/lib/shop-policy/shop-policy.ts';
import { NATIONWIDE_DELIVERY } from '../../src/lib/shop-policy/nationwide-delivery.ts';

const NATIONWIDE = /toàn quốc/iu;

// A shop service word (warranty, exchange, return, refund) as a whole word: "đổi" not in "thay
// đổi" / "biến đổi" / "chuyển đổi" / "hoán đổi" / "trao đổi", "trả" not in "chi trả" / "trả lời",
// "hoàn" only before tiền / trả / lại / phí (not "hoàn toàn", "hoàn thiện").
const SHOP_SERVICE = String.raw`(?<![\p{L}\p{N}])(?:bảo hành|(?<!(?:thay|biến|chuyển|hoán|trao) )đổi|(?<!chi )trả(?! lời)|hoàn (?:tiền|trả|lại|phí))(?![\p{L}\p{N}])`;
// Characters of one sentence: none ends a sentence (". ! ? …" or ";" then a space or the end).
const SAME_SENTENCE = String.raw`(?:(?![.!?…;](?:\s|$))[^])*`;

export const FABRICATED_PATTERNS = [
  /bảo hành\s*5\s*năm/iu,
  /trọn đời/iu,
  // Same claim as "trọn đời", in other words, when the sentence is about a shop service ("Bảo hành
  // vĩnh viễn.", "Đổi trả vĩnh viễn."). A technical sentence ("nỉ và nút bám chặt vĩnh viễn",
  // "làm hỏng vĩnh viễn cấu trúc bề mặt") states no service and is not caught.
  new RegExp(`(?<=${SHOP_SERVICE}${SAME_SENTENCE})vĩnh viễn|vĩnh viễn(?=${SAME_SENTENCE}${SHOP_SERVICE})`, 'iu'),
  /miễn phí/iu,
  /gỗ (thật|tự nhiên)/iu,
  /\d+\s*năm kinh nghiệm/iu,
  /24\s*\/\s*7/iu,
  /bắc âu|scandinav/iu,
  /hàng nghìn khách|khách hàng (đã )?(tin tưởng|hài lòng)|đánh giá từ khách hàng/iu,
  NATIONWIDE,
  /lắp đặt tận nơi/iu,
  /chuyên gia/iu,
  // `(?![-\w])`: the Tailwind palette is named walnut (text-walnut-700), the demo product was not.
  /Eames|Coffee Oak|Nordic|Walnut(?![-\w])/iu,
  /Van Phuc City|Hiệp Bình Phước|Vĩnh Lộc B|Đông Anh|Bình Chánh/iu,
  /T2\s*-\s*CN/iu,
  /hết hàng|còn hàng|tồn kho/iu,
  /Sao chép/iu,
  /caming/iu,
];

export const normalizeText = (text) => text.normalize('NFC').replace(/\s+/g, ' ');

const CONFIRMED_CLAIMS = confirmedClaimTexts().map(normalizeText);

/** `text` with every confirmed claim sentence taken out (each occurrence becomes a space). */
export const withoutConfirmedClaims = (text) => CONFIRMED_CLAIMS.reduce((t, claim) => t.split(claim).join(' '), normalizeText(text));

/** Every fabricated phrase found in `text` (empty when clean), confirmed claims excepted. */
export function findFabricated(text) {
  const t = withoutConfirmedClaims(text);
  const outsideDelivery = t.replace(NATIONWIDE_DELIVERY, ' ');
  return FABRICATED_PATTERNS.flatMap((re) => {
    const m = (re === NATIONWIDE ? outsideDelivery : t).match(re);
    return m ? [m[0]] : [];
  });
}
