// The nationwide delivery claim (`nationwideDelivery` in src/data/shop-policy.json) in the other words
// a blog post may use for it. Both blog gates read it from here:
// - findFabricated (tests/helpers/fabricated-content.mjs) lets "toàn quốc" through only right after a
//   delivery verb ("ship toàn quốc"); "toàn quốc" anywhere else ("số 1 toàn quốc", "khách trên toàn
//   quốc") is still caught, and its other patterns ("miễn phí", "24/7", …) still read the whole text;
// - the policy-claim gate (src/lib/blog/policy-claims.ts) takes `otherClaimWordings` as more ways to
//   state the claim: such a sentence, whole, is the claim; anything added to it is still a mention.
//
// Delivery verbs: the words the claim writes before "toàn quốc" (read from the data), plus "ship" and
// "vận chuyển", each also followed by "hàng". Shop subjects a wording may open with: "shop", "chúng
// tôi", "cửa hàng". Those two short lists are written here by hand because the data has one wording
// only; any other subject or verb ("Bên mình giao toàn quốc.") stays blocked, the stricter side.
// The verb must stand right before "toàn quốc", in the same clause: "Hơn 500 khách trên toàn quốc,
// giao nhanh." is not about delivery for this check, even though the sentence names delivery.
import { normalize } from './claim-values.ts';
import { claimText } from './shop-policy.ts';

const NATIONWIDE = 'toàn quốc';
const OTHER_VERBS = ['ship', 'vận chuyển'];
const SHOP_SUBJECTS = ['shop', 'chúng tôi', 'cửa hàng'];

const claim = claimText('nationwideDelivery');
const claimVerb = new RegExp(`^(.+) ${NATIONWIDE}\\.$`, 'u').exec(normalize(claim))?.[1];
if (claimVerb === undefined) {
  throw new Error(`src/data/shop-policy.json: claim nationwideDelivery "${claim}" no longer ends with "${NATIONWIDE}."; update src/lib/shop-policy/nationwide-delivery.ts`);
}

/** Lower-case verbs that put "toàn quốc" on delivery, each with and without a following "hàng". */
export const DELIVERY_VERBS: readonly string[] = [claimVerb, ...OTHER_VERBS].flatMap((v) => (v.endsWith(' hàng') ? [v] : [v, `${v} hàng`]));

/** "toàn quốc" right after a delivery verb, nothing but whitespace between, as whole words, any case. */
export const NATIONWIDE_DELIVERY = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${DELIVERY_VERBS.map((v) => v.replaceAll(' ', '\\s+')).join('|')})\\s+${NATIONWIDE.replaceAll(' ', '\\s+')}(?![\\p{L}\\p{N}])`,
  'giu',
);

/** Claim sentence -> other sentences that state it: [shop subject] + delivery verb + "toàn quốc." */
export function otherClaimWordings(): Map<string, string[]> {
  const own = normalize(claim);
  const wordings = ['', ...SHOP_SUBJECTS].flatMap((s) => DELIVERY_VERBS.map((v) => `${s ? `${s} ` : ''}${v} ${NATIONWIDE}.`));
  return new Map([[claim, wordings.filter((w) => w !== own)]]);
}
