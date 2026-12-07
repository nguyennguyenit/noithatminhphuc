// The free exchange claim (`freeDefectExchange` in src/data/shop-policy.json: goods faulty through
// the shop or unlike their description are exchanged free of charge) in the other words a blog post
// may use for it. findFabricated (tests/helpers/fabricated-content.mjs) blocks "miễn phí" where a
// post speaks for the shop; it reads the text through `withoutFreeExchange`, which takes out
// "đổi trả miễn phí" ("đổi miễn phí", "đổi trả hàng miễn phí", "đổi mới miễn phí") only in a
// sentence that also states the claim's condition: a fault of the shop ("lỗi do Minh Phúc", "lỗi
// của shop", "lỗi (do) sản xuất") or goods unlike their description ("khác mô tả", "không giống mô tả",
// "sai mô tả"). So "Minh Phúc đổi trả miễn phí nếu hàng lỗi do Minh Phúc." passes, while
// "Minh Phúc đổi trả miễn phí." (no condition), "tư vấn miễn phí", "giao hàng miễn phí" and
// "đổi trả miễn phí ship" (a free delivery the data does not write) are still caught, in the same
// sentence too. Every other pattern of findFabricated still reads the whole text, so "đổi trả miễn
// phí trọn đời" is caught.
//
// The words are written by hand (the data has one wording); the claim is checked when this module
// loads, so a reworded claim fails the build here instead of letting the gate drift from the data.
import { normalize } from './claim-values.ts';
import { claimText } from './shop-policy.ts';

const claim = claimText('freeDefectExchange');
const normal = normalize(claim);
if (!normal.endsWith('đổi trả miễn phí.') || !normal.includes('lỗi do minh phúc') || !normal.includes('mô tả')) {
  throw new Error(`src/data/shop-policy.json: claim freeDefectExchange "${claim}" no longer reads "… lỗi do Minh Phúc … mô tả … đổi trả miễn phí."; update src/lib/shop-policy/free-defect-exchange.ts`);
}

const words = (phrase: string): string => phrase.replaceAll(' ', String.raw`\s+`);
const START = String.raw`(?<![\p{L}\p{N}])`;
const END = String.raw`(?![\p{L}\p{N}])`;

/** Who a fault must belong to for the exchange to be free: the shop, by any name a post gives it. */
const SHOP_WORDS = ['minh phúc', 'shop', 'chúng tôi', 'chúng mình', 'bên mình', 'bên em', 'xưởng'];

/** The claim's condition in a sentence: a fault of the shop or goods unlike their description. */
const CONDITION = new RegExp(
  `${START}(?:lỗi\\s+(?:do|của)\\s+(?:${SHOP_WORDS.map(words).join('|')})|${words('lỗi')}\\s+(?:do\\s+)?${words('sản xuất')}|(?:khác|sai|${words('không giống')}|${words('không đúng')})(?:\\s+với)?\\s+${words('mô tả')})${END}`,
  'iu',
);

/** "đổi trả miễn phí" and its variants, not followed by a delivery or a fee ("miễn phí ship" is a free delivery). */
const FREE_EXCHANGE = new RegExp(
  `${START}đổi(?:\\s+(?:trả|mới))?(?:\\s+hàng)?\\s+${words('miễn phí')}${END}(?!\\s+(?:ship|${words('vận chuyển')}|giao|cước|phí))`,
  'giu',
);

/** Where one sentence ends and the next starts (". ! ? …" or ";" then a space). */
const SENTENCE_BREAK = /(?<=[.!?…;])\s+/u;

/** `text` with each free exchange taken out (a space) in the sentences that state the claim's condition; every other "miễn phí" kept. */
export function withoutFreeExchange(text: string): string {
  return text.split(SENTENCE_BREAK).map((sentence) => (CONDITION.test(sentence) ? sentence.replace(FREE_EXCHANGE, ' ') : sentence)).join(' ');
}
