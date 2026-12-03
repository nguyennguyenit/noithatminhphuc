// Claims the site cannot back up (template copy, demo items, unverified addresses and hours,
// stock wording) and supplier tokens. Shared by the source scan (tests/fabricated-content.test.mjs)
// and the static-output scan (tests/dist/dist-catalog.test.mjs).
// Acceptance: reports/fable-acceptance-dot2.md B10. Matching is case-insensitive on NFC text with
// collapsed whitespace; run it on visible text, not raw HTML (CSS classes and SVG paths).
export const FABRICATED_PATTERNS = [
  // The owner confirmed a 1-year warranty (2026-12-03, /chinh-sach-bao-hanh/); any other length is invented.
  /bảo hành\s*(?!1\s*năm)\d+\s*năm/iu,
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

/** Every fabricated phrase found in `text` (empty when clean). */
export function findFabricated(text) {
  const t = normalizeText(text);
  return FABRICATED_PATTERNS.flatMap((re) => {
    const m = t.match(re);
    return m ? [m[0]] : [];
  });
}
