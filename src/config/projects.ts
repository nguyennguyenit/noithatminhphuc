// Real installations ("Công trình") shown on /cong-trinh and the home page.
// Add only real, customer-approved projects. While the list is empty, the home section
// is hidden and /cong-trinh shows an "updating" message instead of placeholder shops.
// TODO(cần anh cung cấp): ảnh, tên quán, khu vực, số lượng và mẫu đã dùng.

export interface Project {
  name: string;
  /** One of the shop type titles in src/config/shop-types.ts. */
  shopType: string;
  area: string;
  /** e.g. "30 ghế nhựa, 8 bàn tròn". */
  items: string;
  /** Image path under /public, e.g. "/images/cong-trinh/quan-a.jpg". */
  image?: string;
  /** Customer quote, only with the customer's consent. */
  quote?: string;
}

export const projects: Project[] = [];
