// Contact details, store locations and secondary links shown across the site. The shop's confirmed
// facts (warranty, opening hours, delivery terms) are not here: src/data/shop-policy.json is their
// single source of truth, read through claimText() and shown with <Claim> (src/components/common/
// Claim.astro). What stays here is UI structure that points at claims by id. A fact the shop has
// not confirmed yet (`locations`) stays here with `confirmed: false` and is not rendered; once
// rendered, its text is a new line of the visible-copy ledger, tests/copy-ledger.txt, shown in the
// PR's diff.
import type { ClaimId } from '@lib/shop-policy/shop-policy';

export interface StoreFact<T> {
  value: T;
  confirmed: boolean;
}

/** The value when confirmed, otherwise null (render nothing). Only for `locations`, which the shop
 *  has not confirmed yet; a confirmed fact is a claim in src/data/shop-policy.json. */
export function confirmedFact<T>(fact: StoreFact<T>): T | null {
  return fact.confirmed ? fact.value : null;
}

/** Hotline (the same number for calls and Zalo), as used across the site. */
export const contact = {
  hotline: '0799 169 486',
  hotlineHref: 'tel:0799169486',
  zaloHref: 'https://zalo.me/0799169486',
  email: 'noithatminhphuc.nc@gmail.com',
};

/** The hour claims shown next to the contact details, in this order (consultation, then warehouse). */
export const contactHourClaims = ['consultationHours', 'warehouseHours'] as const satisfies readonly ClaimId[];

export interface StoreLocation {
  area: string;
  type: string;
  address: string;
}

/** Office and warehouses from the old site. Addresses are not confirmed by the shop yet. */
export const locations: StoreFact<StoreLocation[]> = {
  value: [
    { area: 'Thủ Đức, TP.HCM', type: 'Văn phòng', address: '69 đường 39 Van Phuc City, Hiệp Bình Phước, Thủ Đức, TP.HCM' },
    { area: 'Bình Chánh, TP.HCM', type: 'Kho miền Nam', address: 'Vĩnh Lộc B, Bình Chánh, TP.HCM' },
    { area: 'Đông Anh, Hà Nội', type: 'Kho miền Bắc', address: 'Liên Hà, Đông Anh, Hà Nội' },
  ],
  confirmed: false,
};

export function mapsHref(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

/** Secondary links in the top utility bar and the mobile menu. */
export const secondaryLinks = [
  { label: 'Theo kiểu quán', href: '/theo-kieu-quan/' },
  { label: 'Công trình', href: '/cong-trinh/' },
  { label: 'Blog', href: '/blog/' },
  { label: 'Liên hệ', href: '/lien-he/' },
] as const;

/** Areas offered in the quote forms. The select starts on an empty "Chọn khu vực" placeholder
 *  and is required, so no area is ever sent that the customer did not pick. */
export const quoteAreas = ['TP. Hồ Chí Minh', 'Hà Nội', 'Tỉnh khác'] as const;

/** Questions shown on the contact page. An answer that states a shop fact starts with that claim,
 *  shown verbatim from src/data/shop-policy.json, followed by `a`. */
export const faqs: { q: string; claim?: ClaimId; a: string }[] = [
  {
    q: 'Giá trên web là giá gì?',
    a: 'Giá hiển thị dạng “Từ X đ” là giá thấp nhất của mẫu. Giá chính xác theo màu và số lượng sẽ có trong báo giá gửi bạn.',
  },
  {
    q: 'Báo giá gồm những gì?',
    a: 'Đơn giá theo mẫu và số lượng bạn cần, thời gian có hàng.',
  },
  { q: 'Bảo hành bao lâu?', claim: 'warranty', a: 'Liên hệ hotline nếu cần hỗ trợ bảo trì.' },
];

export type ServiceIcon = 'shield' | 'message' | 'phone';

/** A service band item: its heading is either a claim (shown verbatim) or a plain title. */
export type ServiceHighlight = { icon: ServiceIcon; text: string } & ({ claim: ClaimId } | { title: string });

/**
 * Service band items (home page and product pages): the warranty claim, "Báo giá qua Zalo" and the
 * hotline. No delivery, assembly or showroom items.
 */
export function serviceHighlights(): ServiceHighlight[] {
  return [
    { icon: 'shield', claim: 'warranty', text: 'Hỗ trợ bảo trì' },
    { icon: 'message', title: 'Báo giá qua Zalo', text: 'Gửi mẫu và số lượng' },
    { icon: 'phone', title: 'Gọi tư vấn', text: contact.hotline },
  ];
}
