// Store facts and secondary links shown across the site, kept in one place so they are easy
// to correct. A fact the shop has not confirmed yet stays here with `confirmed: false` and is
// not rendered (no "[cần xác nhận]" label, no unbacked claim on the live site; once rendered,
// the text is a new line of the visible-copy ledger, tests/copy-ledger.txt, shown in the PR's
// diff). Once the shop confirms a value, set `confirmed: true` and it shows everywhere.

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

/** One line about the shop: the footer's brand line and the summary of /llms.txt. */
export const siteSummary = 'Bàn ghế quán cafe cho chủ quán cafe, trà sữa và quán vỉa hè.';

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

/** A workshop (xưởng) of the shop. Not a showroom: the shop has none (shop-policy.json `noShowroom`). */
export interface Workshop {
  /** Shown as the workshop's name, e.g. "Xưởng Hồ Chí Minh". */
  name: string;
  /** Street and ward, as given. */
  streetAddress: string;
  /** District (huyện). */
  addressLocality: string;
  /** City. */
  addressRegion: string;
  /** The workshop's Google Maps place link, as given by the shop. */
  mapUrl: string;
}

/**
 * The two workshops, given by anh Nguyên through Phương Đại on 05/12/2026 (anh approves the PR
 * before merge). Only these facts: no coordinates, hours, postal code or other listing data.
 * The hotline of each is `contact.hotline`. Shown in the footer and on /lien-he/, and as
 * FurnitureStore JSON-LD (src/lib/seo/json-ld.ts).
 */
export const workshops: readonly Workshop[] = [
  {
    name: 'Xưởng Hồ Chí Minh',
    streetAddress: 'Đường 1A, Vĩnh Lộc B',
    addressLocality: 'Bình Chánh',
    addressRegion: 'Hồ Chí Minh',
    mapUrl: 'https://maps.app.goo.gl/YMZACVKR5y1SdcBb8',
  },
  {
    name: 'Xưởng Hà Nội',
    streetAddress: 'Đường liên thôn, Phượng Dực',
    addressLocality: 'Phú Xuyên',
    addressRegion: 'Hà Nội',
    mapUrl: 'https://maps.app.goo.gl/B9JwCa4grUPTy7Wz5',
  },
];

/** The full address line: "Đường 1A, Vĩnh Lộc B, Bình Chánh, Hồ Chí Minh". */
export function workshopAddress(workshop: Workshop): string {
  return `${workshop.streetAddress}, ${workshop.addressLocality}, ${workshop.addressRegion}`;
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
