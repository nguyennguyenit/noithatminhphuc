// Store facts and secondary links shown across the site, kept in one place so they are easy
// to correct. A fact the shop has not confirmed yet stays here with `confirmed: false` and is
// not rendered (no "[cần xác nhận]" label, no unbacked claim on the live site; once rendered,
// the text is a new line of the visible-copy ledger, tests/copy-ledger.txt, shown in the PR's
// diff). Once the shop confirms a value, set `confirmed: true` and it shows everywhere.
// Policy sentences and the shop's hours are not written here: they come from
// src/data/shop-policy.json through claimText() / policyPage()
// (tests/policy-claims-single-source.test.mjs fails on a copy of them anywhere under src/).
// Relative path (not the @lib alias) so node tests can import this module as is.
import { claimText, policyPage } from '../lib/shop-policy/shop-policy.ts';

export interface StoreFact<T> {
  value: T;
  confirmed: boolean;
}

/** The value of a fact when it is confirmed, otherwise null (render nothing). */
export function confirmedFact<T>(fact: StoreFact<T>): T | null {
  return fact.confirmed ? fact.value : null;
}

/**
 * The warranty terms of a warranty claim sentence: "<prefix> <terms>." gives "<terms>" (the period
 * and what it covers). Any other shape throws, so a reworded claim fails
 * the build instead of showing broken terms.
 */
export function warrantyTerms(claim: string, prefix = 'Bảo hành '): string {
  const terms = claim.startsWith(prefix) && claim.endsWith('.') ? claim.slice(prefix.length, -1).trim() : '';
  if (!terms) throw new Error(`warranty claim "${claim}" must read "${prefix}<terms>."`);
  return terms;
}

/** Confirmed shop claims. No "giao lắp" (delivery with installation): the shop delivers nationwide,
 *  products ship pre-assembled, there is no assembly service and no showroom, so no assembly or
 *  showroom fact is kept here. */
export const storeFacts = {
  /** Warranty terms for the header's utility bar, read from the warranty claim. */
  warranty: { value: warrantyTerms(claimText('warranty')), confirmed: true } as StoreFact<string>,
};

/** One line about the shop: the footer's brand line and the summary of /llms.txt. */
export const siteSummary = 'Bàn ghế quán cafe cho chủ quán cafe, trà sữa và quán vỉa hè.';

/** Hotline (the same number for calls and Zalo), as used across the site. */
export const contact = {
  hotline: '0799 169 486',
  hotlineHref: 'tel:0799169486',
  zaloHref: 'https://zalo.me/0799169486',
  email: 'noithatminhphuc.nc@gmail.com',
};

/** The shop's hours, one line per claim, word for word: consultation (hotline / Zalo), then warehouse. */
export function shopHours(): string[] {
  return [claimText('consultationHours'), claimText('warehouseHours')];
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
 * The two workshops, given by anh Nguyên through Phương Đài on 05/12/2026 (anh approves the PR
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
    streetAddress: 'Đường liên thôn',
    addressLocality: 'xã Phượng Dực',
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

/**
 * Questions shown on the contact page. The price answer quotes the `onePrice` claim; the exchange
 * and warranty answer is the claims of the exchange and warranty policy page.
 */
export const faqs: { q: string; a: string }[] = [
  {
    q: 'Giá trên web là giá gì?',
    a: `Giá hiển thị dạng “Từ X đ” là giá thấp nhất của mẫu. ${claimText('onePrice')} Báo giá gửi bạn ghi tổng tiền theo số lượng.`,
  },
  {
    q: 'Báo giá gồm những gì?',
    a: 'Đơn giá từng mẫu, tổng tiền theo số lượng bạn cần, thời gian có hàng.',
  },
  { q: 'Đổi trả và bảo hành thế nào?', a: policyPage('bao-hanh').items.map((item) => item.text).join(' ') },
];

export type ServiceIcon = 'shield' | 'message' | 'phone';

/** The warranty item of the home page's reasons and of the service band: the warranty and free exchange claims, word for word. */
export const warrantyHighlight = (): { title: string; text: string } => ({ title: claimText('warranty'), text: claimText('freeDefectExchange') });

/**
 * Service band items (home page and product pages): the warranty claims, "Báo giá qua Zalo" and
 * the hotline. No "giao lắp" or showroom items: the shop delivers nationwide, pre-assembled, with
 * no assembly service and no showroom.
 */
export function serviceHighlights(): { icon: ServiceIcon; title: string; text: string }[] {
  return [
    { icon: 'shield' as const, ...warrantyHighlight() },
    { icon: 'message' as const, title: 'Báo giá qua Zalo', text: 'Gửi mẫu và số lượng' },
    { icon: 'phone' as const, title: 'Gọi tư vấn', text: contact.hotline },
  ];
}
