// Store facts and navigation shown across the site, kept in one place so they are easy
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

/** Warranty, delivery and showroom claims. Not confirmed by the shop yet. */
export const storeFacts = {
  /** Warranty period, shown as "Bảo hành 5 năm". */
  warranty: { value: '5 năm', confirmed: false } as StoreFact<string>,
  /** Delivery and installation fee, shown as "Giao & lắp 0đ". */
  deliveryFee: { value: '0đ', confirmed: false } as StoreFact<string>,
  /** Number of showrooms ("3 showroom"); the old data listed an office and two warehouses. */
  showroomCount: { value: 3, confirmed: false } as StoreFact<number>,
};

/** Hotline (the same number for calls and Zalo), as used across the site. */
export const contact = {
  hotline: '0799 169 486',
  hotlineHref: 'tel:0799169486',
  zaloHref: 'https://zalo.me/0799169486',
  email: 'noithatminhphuc.nc@gmail.com',
  // Two old sources disagree (contact page: every day 8–21h; structured data: Mon–Sat 8–18h).
  workingHours: { value: '8:00 – 21:00, thứ Hai – Chủ nhật', confirmed: false } as StoreFact<string>,
};

export interface StoreLocation {
  area: string;
  type: string;
  address: string;
}

/** Office and warehouses from the old site. Not confirmed by the shop yet. */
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

export interface NavCategoryLink {
  label: string;
  href: string;
  /** Short hint used on category tiles. */
  hint: string;
}

/** Product categories shown in the header, footer and the "Chọn theo loại" grid. */
export const productCategories: NavCategoryLink[] = [
  { label: 'Bàn ghế cafe', href: '/san-pham/', hint: 'Tất cả mẫu' },
  { label: 'Ghế cafe', href: '/san-pham/ghe-cafe/', hint: 'Nhựa, lưới, inox, xếp' },
  { label: 'Bàn cafe', href: '/san-pham/ban-cafe/', hint: 'Bàn tròn, bàn vuông' },
  { label: 'Bàn ghế cafe ngoài trời', href: '/san-pham/ban-ghe-ngoai-troi/', hint: 'Cho sân, vỉa hè' },
  { label: 'Xe quầy cafe', href: '/san-pham/xe-quay-cafe/', hint: 'Bán mang đi' },
  { label: 'Phụ kiện', href: '/san-pham/phu-kien/', hint: 'Đệm, chân bàn…' },
];

/** Secondary links in the top utility bar and the mobile menu. */
export const secondaryLinks = [
  { label: 'Theo kiểu quán', href: '/theo-kieu-quan' },
  { label: 'Công trình', href: '/cong-trinh' },
  { label: 'Blog', href: '/blog' },
  { label: 'Liên hệ', href: '/lien-he' },
] as const;

/** Areas offered in the quote forms. */
export const quoteAreas = ['TP. Hồ Chí Minh', 'Hà Nội', 'Tỉnh khác'] as const;

/** Questions shown on the contact page. Answers that need an unconfirmed fact are left out. */
const warranty = confirmedFact(storeFacts.warranty);
const deliveryFee = confirmedFact(storeFacts.deliveryFee);
export const faqs: { q: string; a: string }[] = [
  {
    q: 'Giá trên web là giá gì?',
    a: 'Giá hiển thị dạng “Từ X đ” là giá thấp nhất của mẫu. Giá chính xác theo màu và số lượng sẽ có trong báo giá gửi bạn.',
  },
  {
    q: 'Báo giá gồm những gì?',
    a: 'Đơn giá theo mẫu và số lượng bạn cần, phí giao và lắp đặt, thời gian có hàng.',
  },
  ...(deliveryFee
    ? [{ q: 'Giao hàng và lắp đặt thế nào?', a: `Giao và lắp tại quán, phí giao & lắp ${deliveryFee}. Nhân viên sẽ hẹn lịch khi gửi báo giá.` }]
    : []),
  ...(warranty ? [{ q: 'Bảo hành bao lâu?', a: `Bàn ghế được bảo hành ${warranty}. Liên hệ hotline nếu cần hỗ trợ bảo trì.` }] : []),
];

export type ServiceIcon = 'truck' | 'shield' | 'message' | 'pin' | 'phone';

/**
 * Service band items (home page and product pages): "Báo giá qua Zalo" always, the warranty,
 * delivery and showroom items only once the shop confirms them.
 */
export function serviceHighlights(): { icon: ServiceIcon; title: string; text: string }[] {
  const warranty = confirmedFact(storeFacts.warranty);
  const deliveryFee = confirmedFact(storeFacts.deliveryFee);
  const showrooms = confirmedFact(storeFacts.showroomCount);
  return [
    ...(deliveryFee ? [{ icon: 'truck' as const, title: `Giao & lắp ${deliveryFee}`, text: 'Tại quán' }] : []),
    ...(warranty ? [{ icon: 'shield' as const, title: `Bảo hành ${warranty}`, text: 'Hỗ trợ bảo trì' }] : []),
    { icon: 'message' as const, title: 'Báo giá qua Zalo', text: 'Gửi mẫu và số lượng' },
    { icon: 'phone' as const, title: 'Gọi tư vấn', text: contact.hotline },
    ...(showrooms ? [{ icon: 'pin' as const, title: `Xem mẫu tại ${showrooms} showroom`, text: 'TP.HCM & Hà Nội' }] : []),
  ];
}
