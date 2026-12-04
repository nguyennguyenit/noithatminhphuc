// Words that state a shop policy or a service commitment (warranty, maintenance, delivery, returns,
// opening hours, payment, deposit, assembly, ...). src/data/shop-policy.json is the single source of
// truth for every such sentence, so outside it these words may appear only:
// - in src: nowhere except the JSON, the blog content-gate (a matcher, not page copy;
//   POLICY_WORDING_SOURCE_PATHS, exact paths) and blog drafts, which are never built
//   (tests/helpers/src-scan.mjs; tests/props/policy-phrases-fail-closed.test.mjs scans the rest);
// - on a page: inside a [data-claim] element whose whole text is claimText(id), or inside a
//   [data-policy-title] element whose whole text is the policy page's title
//   (tests/helpers/claim-surfaces.mjs, used on the static build, the dev server and in tests/props).
// The check is fail-closed: a phrase anywhere else is reported, whatever sentence it is in. Matching
// runs on folded text (lower case, diacritics and đ removed, whitespace collapsed), so "Bảo Hành",
// "bao hanh" and an NFD "bảo hành" are the same phrase.


/** Paths under src/ that define or detect policy wording, not visitor-facing copy. The src scan
 *  skips these. `lib/blog/content-gate.ts` is the blog's matcher: it must name the topics it
 *  rejects, and may cite an allowlisted claim as an example. */
export const POLICY_WORDING_SOURCE_PATHS = new Set([
  'data/shop-policy.json',
  'lib/blog/content-gate.ts',
]);

/** Lower case, no diacritics, đ -> d, whitespace collapsed. */
export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/giu, 'd').toLowerCase().replace(/\s+/g, ' ');

/** On folded text. Each entry names what it stands for, for the report. */
export const POLICY_PHRASES = [
  ['bảo hành', /\bbao hanh\b/],
  ['bảo trì / bảo dưỡng', /\bbao (tri|duong)\b/],
  ['giao hàng / giao tận nơi', /\bgiao (hang|tan)\b/],
  ['vận chuyển / ship', /\bvan chuyen\b|\b(free ?)?ship(ping)?\b/],
  ['đổi trả / đổi mới / hoàn tiền', /\bdoi (tra|moi|hang)\b|\btra hang\b|\bhoan (tien|tra)\b/],
  ['giờ mở cửa / làm việc', /\b(mo|dong) cua\b|\bgio (lam viec|mo)\b/],
  ['khung giờ', /\b\d{1,2} ?(:|h) ?\d{0,2} ?(-|–|—|den) ?\d{1,2} ?(:|h)|\b24 ?\/ ?7\b/],
  ['lắp sẵn / lắp đặt / lắp ráp', /\blap (san|dat|rap)\b/],
  ['kiểm hàng', /\bkiem hang\b/],
  ['thanh toán / COD', /\bthanh toan\b|\bcod\b/],
  ['đặt cọc', /\bdat coc\b/],
  ['giá sỉ / một giá', /\bgia si\b|\bmot gia\b/],
  ['showroom', /\bshowroom\b/],
  ['miễn phí', /\bmien phi\b/],
];

/** The policy phrases found in `text` (empty when none): [{ phrase, match }], match in folded form. */
export function policyPhrasesIn(text) {
  const t = fold(text);
  return POLICY_PHRASES.flatMap(([phrase, re]) => {
    const m = t.match(re);
    return m ? [{ phrase, match: m[0] }] : [];
  });
}
