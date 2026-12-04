// Store facts and secondary links shown across the site, kept in one place so they are easy
// to correct. A fact the shop has not confirmed yet stays here with `confirmed: false` and is
// not rendered (no "[cần xác nhận]" label, no unbacked claim on the live site; the page tests
// in tests/helpers/fabricated-content.mjs reject unconfirmed warranty years, addresses and
// opening hours). Once the shop confirms a value, set `confirmed: true` and it shows everywhere.

export interface StoreFact<T> {
  value: T;
  confirmed: boolean;
}

/** The value of a fact when it is confirmed, otherwise null (render nothing). */
export function confirmedFact<T>(fact: StoreFact<T>): T | null {
  return fact.confirmed ? fact.value : null;
}

/** Confirmed shop claims. Delivery, assembly and showrooms are not offered: products ship
 *  pre-assembled, and the shop has no showroom, so those facts are not kept here. */
export const storeFacts = {
  /** Warranty period, shown as "Bảo hành 1 năm". Confirmed 03/12/2026. */
  warranty: { value: '1 năm', confirmed: true } as StoreFact<string>,
};

/** Hotline (the same number for calls and Zalo), as used across the site. */
export const contact = {
  hotline: '0799 169 486',
  hotlineHref: 'tel:0799169486',
  zaloHref: 'https://zalo.me/0799169486',
  email: 'noithatminhphuc.nc@gmail.com',
  /** Warehouse hours. Confirmed 03/12/2026. Days of the week were not confirmed. */
  warehouseHours: { value: '8:00 – 20:00', confirmed: true } as StoreFact<string>,
  /** Consultation hours (hotline / Zalo). Confirmed 03/12/2026. Days of the week were not confirmed. */
  consultationHours: { value: '8:00 – 21:00', confirmed: true } as StoreFact<string>,
};

/** Confirmed hour lines for the page: "Tư vấn 8:00 – 21:00", "Kho 8:00 – 20:00". */
export function confirmedHours(): { label: string; value: string }[] {
  const lines: { label: string; value: string }[] = [];
  const consultation = confirmedFact(contact.consultationHours);
  const warehouse = confirmedFact(contact.warehouseHours);
  if (consultation) lines.push({ label: 'Tư vấn', value: consultation });
  if (warehouse) lines.push({ label: 'Kho', value: warehouse });
  return lines;
}

/** Confirmed hours as schema.org OpeningHoursSpecification clock times (HH:MM). */
export function openingHoursForSchema(): { name: string; opens: string; closes: string }[] {
  return confirmedHours().map(({ label, value }) => {
    const match = value.match(/^(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})$/);
    if (!match) throw new Error(`Hours "${value}" must look like 8:00 – 20:00`);
    const pad = (hour: string, minute: string) => `${hour.padStart(2, '0')}:${minute}`;
    return { name: label, opens: pad(match[1], match[2]), closes: pad(match[3], match[4]) };
  });
}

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
  { label: 'Theo kiểu quán', href: '/theo-kieu-quan' },
  { label: 'Công trình', href: '/cong-trinh' },
  { label: 'Blog', href: '/blog' },
  { label: 'Liên hệ', href: '/lien-he' },
] as const;

/** Areas offered in the quote forms. The select starts on an empty "Chọn khu vực" placeholder
 *  and is required, so no area is ever sent that the customer did not pick. */
export const quoteAreas = ['TP. Hồ Chí Minh', 'Hà Nội', 'Tỉnh khác'] as const;

/** Questions shown on the contact page. Answers that need an unconfirmed fact are left out. */
const warranty = confirmedFact(storeFacts.warranty);
export const faqs: { q: string; a: string }[] = [
  {
    q: 'Giá trên web là giá gì?',
    a: 'Giá hiển thị dạng “Từ X đ” là giá thấp nhất của mẫu. Giá chính xác theo màu và số lượng sẽ có trong báo giá gửi bạn.',
  },
  {
    q: 'Báo giá gồm những gì?',
    a: 'Đơn giá theo mẫu và số lượng bạn cần, thời gian có hàng.',
  },
  ...(warranty ? [{ q: 'Bảo hành bao lâu?', a: `Bàn ghế được bảo hành ${warranty}. Liên hệ hotline nếu cần hỗ trợ bảo trì.` }] : []),
];

export type ServiceIcon = 'shield' | 'message' | 'phone';

/**
 * Service band items (home page and product pages): "Báo giá qua Zalo" always, plus the
 * warranty once the shop confirms it. No delivery, assembly or showroom items.
 */
export function serviceHighlights(): { icon: ServiceIcon; title: string; text: string }[] {
  const warranty = confirmedFact(storeFacts.warranty);
  return [
    ...(warranty ? [{ icon: 'shield' as const, title: `Bảo hành ${warranty}`, text: 'Hỗ trợ bảo trì' }] : []),
    { icon: 'message' as const, title: 'Báo giá qua Zalo', text: 'Gửi mẫu và số lượng' },
    { icon: 'phone' as const, title: 'Gọi tư vấn', text: contact.hotline },
  ];
}
