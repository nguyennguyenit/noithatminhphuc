// The nationwide delivery claim (`nationwideDelivery` in src/data/shop-policy.json) in the other words
// a blog post may use for it. Both parts of the blog gate read it from here:
// - findFabricated (tests/helpers/fabricated-content.mjs) lets "toàn quốc" through after a delivery
//   or sales verb of the same clause ("ship hàng toàn quốc", "bán và giao toàn quốc", "cung cấp bàn
//   ghế cafe toàn quốc"); "toàn quốc" with no such verb before it ("số 1 toàn quốc", "500 khách trên
//   toàn quốc") is still caught, so is a count or a ranking between the verb and it ("bán chạy
//   nhất toàn quốc", "phục vụ hơn 5000 quán toàn quốc"), and its other patterns ("miễn phí",
//   "24/7", ...) still read the whole text;
// - the policy-claim gate (src/lib/blog/policy-claims.ts) takes `otherClaimWordings` as more ways to
//   state the claim whole.
//
// Verbs: the words the claim writes before "toàn quốc" (read from the data), plus the hand-written
// OTHER_VERBS, since the data has one wording only. The verb must stand before "toàn quốc" in the
// same clause (no ". ! ? … , ;" between them): "Hơn 500 khách trên toàn quốc, giao nhanh." is not
// about delivery for this check, even though the sentence names delivery.
import { normalize } from './claim-values.ts';
import { claimText } from './shop-policy.ts';

const NATIONWIDE = 'toàn quốc';
const OTHER_VERBS = ['ship', 'vận chuyển'];
/** More verbs that put "toàn quốc" on where the shop sells and delivers. */
const SALES_VERBS = ['giao', 'gửi', 'bán', 'cung cấp', 'phục vụ'];
const SHOP_SUBJECTS = ['shop', 'chúng tôi', 'cửa hàng'];

const claim = claimText('nationwideDelivery');
const claimVerb = new RegExp(`^(.+) ${NATIONWIDE}\\.$`, 'u').exec(normalize(claim))?.[1];
if (claimVerb === undefined) {
  throw new Error(`src/data/shop-policy.json: claim nationwideDelivery "${claim}" no longer ends with "${NATIONWIDE}."; update src/lib/shop-policy/nationwide-delivery.ts`);
}

/** Lower-case verbs that put "toàn quốc" on delivery, each with and without a following "hàng". */
export const DELIVERY_VERBS: readonly string[] = [claimVerb, ...OTHER_VERBS].flatMap((v) => (v.endsWith(' hàng') ? [v] : [v, `${v} hàng`]));

/** Between the verb and "toàn quốc": no digit and no ranking word, which make it a boast, not where the shop delivers. */
const PLAIN_WORDS = String.raw`(?:(?!nhất(?![\p{L}])|hàng\s+đầu|số\s+một|top(?![\p{L}]))[^.!?…,;\d])*?`;

/** A delivery or sales verb, then plain words of the same clause, then "toàn quốc", as whole words, any case. */
export const NATIONWIDE_DELIVERY = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${[...DELIVERY_VERBS, ...SALES_VERBS].map((v) => v.replaceAll(' ', '\\s+')).join('|')})(?![\\p{L}\\p{N}])${PLAIN_WORDS}(?<![\\p{L}\\p{N}])${NATIONWIDE.replaceAll(' ', '\\s+')}(?![\\p{L}\\p{N}])`,
  'giu',
);

/** Claim sentence -> other sentences that state it: [shop subject] + delivery verb + "toàn quốc." */
export function otherClaimWordings(): Map<string, string[]> {
  const own = normalize(claim);
  const wordings = ['', ...SHOP_SUBJECTS].flatMap((s) => DELIVERY_VERBS.map((v) => `${s ? `${s} ` : ''}${v} ${NATIONWIDE}.`));
  return new Map([[claim, wordings.filter((w) => w !== own)]]);
}
