---
phase: 4
title: "Link danh mục, sản phẩm nổi bật, redirect vercel.json"
status: completed
priority: P1
effort: "2h"
dependencies: [3]
---

# Phase 04: Link danh mục, sản phẩm nổi bật, redirect `vercel.json`

## Goal
Mọi link danh mục/sản phẩm trỏ đúng route có trang 200; danh mục chưa có trên CMS hiển thị trang rỗng tử tế; không sản phẩm/category bịa.

## Lỗi / check
- Lỗi (5) → `link:/san-pham/{ghe,ban,tu,giuong,phu-kien}` (5), `header-dropdown:Ghế`.
- Lỗi (8) → `link:/san-pham/ban-ghe-cnc`, `home-featured-product`.
- Lỗi (9) → `prod-redirect:/san-pham`.

## Bằng chứng nguyên nhân
- `Header.astro:12-18` `productCategories` + `Footer.astro` `productLinks`: 5 slug hardcode; CMS chỉ có `ban-ghe-ngoai-troi` → `[category].astro` `if (!category) return Astro.redirect('/404')`.
- `[category].astro` `fallbackProducts` (4 sản phẩm demo, slug không tồn tại) hiện khi danh mục có 0 sản phẩm → link 302→/404.
- `queries.ts:1-11` `FEATURED_PRODUCTS` không lấy `categorySlug`; `FeaturedProductsSection.astro:67` href `/san-pham/${slug}`; `ProductCard.astro` đã có mẫu đúng `/san-pham/${categorySlug}/${slug}`. Section còn `fallbackProducts` demo 8 sản phẩm.
- `vercel.json` `redirects: /san-pham → /san-pham/tat-ca`; không có route/category `tat-ca`; `/san-pham` (`src/pages/san-pham/index.astro`) chính là trang "Tất cả sản phẩm", tab "Tất cả" cũng trỏ `/san-pham`.

## Ràng buộc từ bộ kiểm chứng
`drives/home-navigation.mjs:102-123`: hover "Sản phẩm" phải thấy **đúng một** link tên **chính xác "Ghế"** (`exact: true`, không `.first()` → 2 link "Ghế" = strict-mode violation → exit 2) và click ra document 200 khác `/404`. ⇒ Menu chỉ dựng từ CMS làm `header-dropdown-opens` fail → loại phương án "chỉ CMS".

## Quyết định lỗi 5
| | A. 5 danh mục template + CMS | A'. Chỉ `ghe` + CMS (chọn mặc định) | B. Menu chỉ CMS | C. Mọi slug lạ thành 200 |
|---|---|---|---|---|
| Qua check không sửa check | Có | Có | Không (`header-dropdown-opens`) | Có |
| Bịa dữ liệu | 5 trang danh mục chủ site chưa từng yêu cầu: brief `first-prompt:1,6` là "bàn ghế cà phê ngoài trời và trong nhà", danh mục "Bàn ghế ngoài trời, Bàn ghế trong nhà, Phụ kiện..."; Ghế/Bàn/Tủ/Giường chỉ từ template (`docs/wireframes.md:21,154`) | 1 trang danh mục chưa có trên CMS, giữ chỉ vì drive ghim nhãn "Ghế" | Không | Không |
| UX menu | Giữ IA template | Menu ngắn "Bàn ghế ngoài trời, Ghế" | — | — |
| Soft-404 | 5 slug, `noindex` | 1 slug, `noindex` | — | Mọi slug gõ sai thành 200 |

Mặc định **A'** (Fable B2): sát ràng buộc "không bịa category, ưu tiên category CMS". Chỉ đổi sang A khi anh xác nhận 5 danh mục là kế hoạch thật (câu hỏi mở 5; đổi = thêm 4 phần tử vào `PLANNED_CATEGORIES` và chuyển 4 slug từ must-be-absent sang must-pass). <!-- Fable B2 -->

`src/lib/navigation.ts` là nguồn duy nhất:
- `PLANNED_CATEGORIES = [{ slug: 'ghe', name: 'Ghế', icon: '🪑' }]`; comment nói đúng sự thật: giữ vì bộ kiểm chứng ghim nhãn "Ghế" (`home-navigation.mjs:106`), chưa có trên CMS, `TODO(cần anh cung cấp)` tạo trên Sanity hoặc thay bằng danh mục thật. <!-- Fable B2 -->
- Thứ tự menu: category CMS trước, rồi mục dự kiến chưa có trên CMS; khử trùng theo slug. **Nhãn dự kiến thắng** cho slug dự kiến (giữ chính xác "Ghế"). Coupling ghi vào "Cần anh cung cấp": không tạo category CMS tên đúng "Ghế" với slug khác `ghe` (2 link "Ghế" → drive strict-mode exit 2). <!-- Red Team: exact 'Ghế' -->
- `getNavCategories()`: fetch `ALL_CATEGORIES` với timeout ngắn (`signal: AbortSignal.timeout(2500)`, `@sanity/client` `fetch(query, params, { signal })`) và `.catch(() => [])` + `console.warn` (tiền lệ `src/pages/san-pham/[category]/[slug].astro:71-75`) → menu không làm sập hay treo trang, đặc biệt `/lien-he` (trang thu lead, nay SSR). <!-- Red Team: Sanity dependency; Fable NB3 -->
- **Một lần fetch mỗi request**: `getNavCategories(Astro.request)` nhớ promise trong `WeakMap<Request, Promise<NavCategory[]>>` cấp module (khoá theo object request → tự giải phóng, không giữ dữ liệu cũ giữa request); Header và Footer dùng chung. Không cần `App.Locals`/`src/env.d.ts`. <!-- Red Team: 3 queries per request; Fable NB7 -->

## Files
- Create: `src/lib/navigation.ts`.
- Modify: `src/components/layout/Header.astro` (dropdown dùng `getNavCategories`), `src/components/layout/Footer.astro` (`productLinks` → `getNavCategories`).
- Modify: `src/pages/san-pham/[category].astro` (danh mục dự kiến chưa có trên CMS → 200 empty-state + `noindex`; slug lạ vẫn `/404`; xoá `fallbackProducts`; 0 sản phẩm → empty-state thay vì demo).
- Modify: `src/layouts/BaseLayout.astro` (prop tuỳ chọn `noindex` → `<meta name="robots" content="noindex">`, nếu phase 03 chưa thêm; kiểm tra không trùng meta robots sẵn có).
- Modify: `src/components/home/CategoryGridSection.astro` (fallback khi CMS rỗng = `PLANNED_CATEGORIES`).
- Modify: `src/lib/queries.ts` (`FEATURED_PRODUCTS` thêm `"categorySlug": category->slug.current` và lọc `defined(category->slug.current)`).
- Modify: `src/components/home/FeaturedProductsSection.astro` (href `/san-pham/${categorySlug}/${slug}`; xoá `fallbackProducts`; 0 sản phẩm → không render section).
- Modify: `vercel.json` (xoá mảng `redirects`; giữ `headers`).

## Tests Before (red)
9 check trên đỏ trong prove `phase-03`. Trước khi sửa: snapshot `ALL_CATEGORIES` + `FEATURED_PRODUCTS` (lệnh trong `plan.md`) để xác nhận vẫn 1 category, sản phẩm nổi bật có category.

## Steps
1. `navigation.ts` + `getNavCategories(request)` như trên.
2. Header/Footer dùng `await getNavCategories(Astro.request)`; markup/class giữ nguyên.
3. `[category].astro` — narrowing tường minh để qua `astro/tsconfigs/strict` (không dùng `planned.name` sau điều kiện gộp, vì TS18048): <!-- Red Team: TS narrowing -->
   ```ts
   const planned = PLANNED_CATEGORIES.find((c) => c.slug === categorySlug);
   const categoryName = category?.name ?? planned?.name;
   if (!categoryName) return Astro.redirect('/404');
   ```
   `displayProducts = products`; khi rỗng: khối empty-state server-side ("Danh mục đang được cập nhật" + nút `/lien-he` + hotline), ẩn sidebar lọc/nút "Bộ lọc"; `noindex` khi `!category`. Script lọc client đã dùng optional chaining + `JSON.parse(... || '[]')` → không lỗi console khi grid rỗng (xác nhận bởi `crawl:/san-pham/ghe`).
4. `queries.ts` + `FeaturedProductsSection.astro` như trên (giữ markup card).
5. `CategoryGridSection.astro`: fallback = `PLANNED_CATEGORIES`.
6. `vercel.json`: xoá `redirects`.

## Tests After (green)
- `pnpm run check` 0 error (bắt lỗi TS mà prove không thấy).
- `env -u FORMSPREE_ENDPOINT pnpm build` exit 0 (đổi `vercel.json`, thêm fetch ở Header/Footer). Dọn `dist/`, `.vercel/output/`. <!-- Fable B1 -->
- prove `phase-04` exit **0** + gate jq (`plan.md`):
  - **must-pass-present**: `link:/san-pham/ghe`, `crawl:/san-pham/ghe`, `header-dropdown-opens`, `header-dropdown:Ghế`, `home-featured-product`, `link:/san-pham/ban-ghe-ngoai-troi/ban-ghe-cnc`, `catalog-index`, `catalog-category`, `catalog-product-from-category`, `catalog-product-detail`, `catalog-product-contact-cta`, `catalog-console`, cộng must-pass phase 01–03.
  - **must-be-absent**: `link:/san-pham/ban`, `link:/san-pham/tu`, `link:/san-pham/giuong`, `link:/san-pham/phu-kien`, `link:/san-pham/ban-ghe-cnc`, `prod-redirect:/san-pham`. <!-- Fable B2 -->
  - bug/precondition fail = **0**.

## Regression gate
prove exit 0; gate jq xanh; `pnpm run check` 0 error.

## Extension trace
Biến thể kế tiếp: anh tạo category `ghe` trên Sanity. Hợp đồng ổn định: slug là khoá, nhãn menu của slug dự kiến cố định. Đổi: không gì trong code — `[category].astro` đi nhánh CMS (bỏ `noindex`), menu vẫn "Ghế". Không còn trang prerender nên không có menu "đóng băng" lúc build (phase 01 chuyển `/lien-he` sang SSR). Muốn menu theo tên CMS → phải cập nhật drive (`/maintain-verification-skill`, ngoài phạm vi). <!-- Red Team: extension trace corrected -->

## Risk / Rollback
- Thêm 1 query Sanity CDN mỗi request (Header+Footer dùng chung, timeout 2.5s), lỗi/treo fetch → menu rơi về danh mục dự kiến.
- `/san-pham` production: bỏ redirect → phục vụ trang SSR `/san-pham` (dev đã chứng minh 200; production `[INFERENCE]` vì dev không áp `vercel.json`).
- Rollback: revert file của phase.
