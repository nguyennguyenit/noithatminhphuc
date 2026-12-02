// Store facts and navigation shown across the site, kept in one place so they are easy
// to correct. The facts marked UNVERIFIED have not been confirmed by the shop yet; they
// are shown on the site as plain text (no "[cần xác nhận]" label). Edit them here only.

/** UNVERIFIED: warranty, delivery and showroom claims. Confirm with the shop. */
export const storeFacts = {
  /** Warranty period, e.g. shown as "Bảo hành 5 năm". */
  warranty: '5 năm',
  /** Delivery and installation fee, e.g. shown as "Giao & lắp 0đ". */
  deliveryFee: '0đ',
  /** Number of showrooms shown in headlines ("3 showroom"). */
  showroomCount: 3,
} as const;

/** UNVERIFIED: hotline. The same number is used for calls and Zalo. */
export const contact = {
  hotline: '0799 169 486',
  hotlineHref: 'tel:0799169486',
  zaloHref: 'https://zalo.me/0799169486',
  email: 'noithatminhphuc.nc@gmail.com',
  // The previous contact page said "8:00 - 21:00 (T2 - CN)" while the structured data
  // on the home page says Monday–Saturday 08:00–18:00. Kept the visible one; confirm.
  workingHours: '8:00 – 21:00, thứ Hai – Chủ nhật',
} as const;

export interface StoreLocation {
  area: string;
  type: string;
  address: string;
}

export const locations: StoreLocation[] = [
  { area: 'Thủ Đức, TP.HCM', type: 'Văn phòng', address: '69 đường 39 Van Phuc City, Hiệp Bình Phước, Thủ Đức, TP.HCM' },
  { area: 'Bình Chánh, TP.HCM', type: 'Kho miền Nam', address: 'Vĩnh Lộc B, Bình Chánh, TP.HCM' },
  { area: 'Đông Anh, Hà Nội', type: 'Kho miền Bắc', address: 'Liên Hà, Đông Anh, Hà Nội' },
];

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

/** Questions shown on the contact page and under blog posts. */
export const faqs = [
  {
    q: 'Giá trên web là giá gì?',
    a: 'Giá hiển thị dạng “Từ X đ” là giá tham khảo. Giá chính xác theo màu và số lượng sẽ có trong báo giá gửi bạn.',
  },
  {
    q: 'Báo giá gồm những gì?',
    a: 'Đơn giá theo mẫu và số lượng bạn cần, phí giao và lắp đặt, thời gian có hàng.',
  },
  {
    q: 'Giao hàng và lắp đặt thế nào?',
    a: `Giao và lắp đặt tận quán, phí giao & lắp ${storeFacts.deliveryFee}. Nhân viên sẽ hẹn lịch khi gửi báo giá.`,
  },
  {
    q: 'Bảo hành bao lâu?',
    a: `Bàn ghế được bảo hành ${storeFacts.warranty}. Liên hệ hotline nếu cần hỗ trợ bảo trì.`,
  },
] as const;
