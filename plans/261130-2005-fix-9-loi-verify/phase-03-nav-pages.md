---
phase: 3
title: "Link điều hướng tới trang không tồn tại"
status: completed
priority: P1
effort: "1h"
dependencies: [2]
---

# Phase 03: Link điều hướng tới trang không tồn tại

## Goal
Mọi link header/footer/home (ngoài danh mục — phase 04) dẫn tới trang 200 có nội dung thật; không trang nào bịa nội dung.

## Lỗi / check
- Lỗi (4) → `link:/bo-suu-tap`, `header-click:Bộ sưu tập`.
- Lỗi (6) → `link:/gio-hang`.
- Lỗi (7) → `link:/gioi-thieu`, `link:/cau-hoi-thuong-gap`, `link:/chinh-sach-bao-hanh`, `link:/chinh-sach-giao-hang`.

## Ràng buộc từ bộ kiểm chứng (không sửa được)
- `drives/home-navigation.mjs:10` `HEADER_NAV = ['Sản phẩm', 'Bộ sưu tập', 'Blog', 'Liên hệ']`: `header-click:<label>` và `mobile-menu-opens` đòi đủ 4 link → **không được bỏ** "Bộ sưu tập"; phải có trang 200.
- `link:*`/`crawl:*` sinh từ link thực tế trên trang → link bị bỏ thì không còn check; link mới thêm phải 200.

## Quyết định
### Lỗi 4 — `/bo-suu-tap`: tạo trang dùng dữ liệu thật
`src/pages/bo-suu-tap.astro` (`prerender = false`, như các trang catalog): `BaseLayout` + `Header` + h1 "Bộ sưu tập" + tái dùng `CategoryGridSection` (đã fetch `ALL_CATEGORIES` từ CMS) + `Footer`. Không thêm khái niệm "collection" mới. `TODO(cần anh cung cấp)`: nếu "Bộ sưu tập" nghĩa khác danh mục (bộ sưu tập theo mùa/phong cách) cần schema + nội dung.

### Lỗi 6 — `/gio-hang`: bỏ icon giỏ hàng (chọn)
| | A. Bỏ icon (chọn) | B. Trang `/gio-hang` "đặt qua hotline" |
|---|---|---|
| Trung thực | Site không có giỏ hàng; badge "0" hardcode là giả | Trang tồn tại nhưng giả lập tính năng không có |
| Diff | Xoá 1 khối + import `ShoppingCart` | +1 trang |
| Rủi ro | Mất icon quen thuộc | Khách tưởng có giỏ hàng |

### Lỗi 7 — trang giới thiệu/FAQ/chính sách: bỏ link (chọn, cần anh xác nhận)
| | A. Trang tối giản "đang cập nhật" + `noindex` | B. Bỏ link (chọn) |
|---|---|---|
| Nội dung giả | Không, nhưng là trang rỗng công khai | Không |
| UX | Khách bấm vào trang rỗng → mất tin cậy | Cột "Hỗ trợ" chỉ còn "Liên hệ"; About mất CTA |
| SEO | Thin page (cần `noindex` + sửa `filter` sitemap trong `astro.config.mjs`) | Không ảnh hưởng |
| Khôi phục | Thay nội dung | Thêm trang + thêm lại link (1 dòng/link) |
| Pháp lý | Trang chính sách rỗng có thể tệ hơn không có | Site chỉ thu lead, không đặt hàng online |

## Files
- Create: `src/pages/bo-suu-tap.astro`.
- Modify: `src/components/layout/Header.astro` (khối Cart + import `ShoppingCart`).
- Modify: `src/components/layout/Footer.astro` (`supportLinks` chỉ giữ `/lien-he`, kèm comment `TODO(cần anh cung cấp)` liệt kê 3 trang chờ nội dung).
- Modify: `src/components/home/AboutIntroSection.astro` (bỏ `<a href="/gioi-thieu">Tìm hiểu thêm</a>`, comment `TODO(cần anh cung cấp)`).
- Modify: `src/components/home/CategoryGridSection.astro` (bỏ mục fallback `{ slug: 'bo-suu-tap' }` → `/san-pham/bo-suu-tap` 404 khi CMS trả rỗng; phase 04 thay cả fallback bằng `PLANNED_CATEGORIES`). <!-- Red Team: phase ordering -->

## Tests Before (red)
- 7 check trên đỏ trong prove `phase-02`.

## Steps
1. Tạo `bo-suu-tap.astro` như mô tả; h1 duy nhất; không fallback demo mới.
2. Header: xoá khối `<!-- Cart -->` và `ShoppingCart` khỏi import.
3. Footer `supportLinks`: còn `[{ href: '/lien-he', label: 'Liên hệ' }]`.
4. AboutIntroSection: xoá link "Tìm hiểu thêm".
5. CategoryGridSection: xoá mục fallback `bo-suu-tap`.

## Tests After (green)
- `pnpm run check` 0 error; prove `phase-03` + gate jq (`plan.md`):
  - **must-pass-present**: `link:/bo-suu-tap`, `header-click:Bộ sưu tập`, `crawl:/bo-suu-tap`, `mobile-menu-opens`, `mobile-menu-navigates`, `link:/san-pham/ban-ghe-ngoai-troi` (card CMS trên `/bo-suu-tap`), cộng toàn bộ must-pass của phase 01–02.
  - **must-be-absent** (link bị bỏ, không còn check): `link:/gio-hang`, `link:/gioi-thieu`, `link:/cau-hoi-thuong-gap`, `link:/chinh-sach-bao-hanh`, `link:/chinh-sach-giao-hang`.
  - bug/precondition fail = **9** (toàn lỗi 5/8/9).
- Lưu ý: kết quả phụ thuộc dữ liệu CMS sống; snapshot `ALL_CATEGORIES` lưu cùng evidence (lệnh trong `plan.md`).

## Regression gate
prove exit 1, đúng 9 fail: 5 `link:/san-pham/{ghe,ban,tu,giuong,phu-kien}`, `header-dropdown:Ghế`, `link:/san-pham/ban-ghe-cnc`, `home-featured-product`, `prod-redirect:/san-pham`.

## Risk / Rollback
Nếu anh chọn phương án A cho lỗi 7: thay bước 3–4 bằng 4 trang tối giản; cần thêm prop `noindex` cho `BaseLayout` **ngay trong phase này** (phase 04 cũng dùng prop đó — làm một lần ở phase nào đến trước) và loại 4 trang khỏi sitemap qua `filter` trong `astro.config.mjs` — `@astrojs/sitemap` có đưa route SSR pathname tĩnh vào sitemap (`node_modules/@astrojs/sitemap/dist/index.js:56-74`; build baseline: sitemap có `/`, `/blog/`, `/lien-he/`, `/san-pham/`). Rollback: revert file. <!-- Red Team: phase ordering; Fable NB1 sitemap correction -->
