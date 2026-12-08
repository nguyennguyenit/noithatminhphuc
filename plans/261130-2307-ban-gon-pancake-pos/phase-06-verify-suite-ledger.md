---
phase: 6
title: "Bộ verify: sổ check cũ→mới"
status: completed
priority: P1
effort: "chưa ước"
dependencies: [4, 5]
---

# Phase 06: Cập nhật bộ verify theo phạm vi mới (không nới, không xoá không thay)

## Goal
`prove` chạy được trên site không Sanity; mỗi check cũ có dòng **giữ / thay bằng check tương đương hoặc chặt hơn / bỏ có lý do**; cổng "số check `bug`+`precondition` không giảm" giữ.

Sửa `.cursor/skills/verify-noithatminhphuc/**` chỉ theo đúng bảng dưới (brief update1: phải ghi rõ trong plan và Fable đồng ý).

## Sổ check (đợt 2)

| Check cũ | Xử lý | Check mới / lý do |
|---|---|---|
| `home-load` (h1 `/Nội thất đẹp/`) | Thay | h1 khớp `/Bàn ghế cafe/` (H1 trang chủ mới; brief §3 trang chính) + title giữ |
| `home-console`, `home-assets`, `logo-home`, `mobile-menu-opens`, `mobile-menu-navigates`, `link:*`, `crawl:*`, `prod-redirect:*` | Giữ | — (`prod-redirect:*` tự sinh theo redirect mới) |
| `header-click:{Sản phẩm,Bộ sưu tập,Blog,Liên hệ}` | Giữ | `HEADER_NAV` không đổi |
| `header-dropdown-opens` | Thay | link "Ghế cafe" hiện khi hover |
| `header-dropdown:Ghế` | Thay | `header-dropdown:Ghế cafe`: 200 **và** path đúng `/san-pham/ghe-cafe/` (chặt hơn: cũ chỉ cần ≠ `/404`) |
| `hero-cta:Xem sản phẩm` (h1 `/Tất cả sản phẩm/`) | Thay | h1 `/^Bàn ghế cafe$/` (neo, vì H1 trang chủ cũng chứa cụm này), path `/san-pham` |
| `hero-cta:Liên hệ tư vấn` | Giữ | — |
| `home-third-party-requests`, `external-links-not-followed` | Giữ | observation |
| `catalog-index`, `catalog-category`, `catalog-product-from-category`, `catalog-product-detail`, `catalog-product-contact-cta`, `home-featured-product`, `catalog-console` | Giữ | nguồn = snapshot thay CMS (chỉ sửa chữ mô tả). Điều kiện: trang mới giữ hook DOM `main div.flex.flex-wrap a`, `div.grid > a`, `#product-grid`, `[data-product-count]`, heading "Sản phẩm yêu thích"; đổi selector nào thì thêm dòng "Thay" |
| `catalog-category-real-products` (observation) | Thay (chặt hơn) | severity `bug`, và so tên trên trang với `title` các mẫu trong bảng map của danh mục đó (không chỉ "không có tên demo") |
| `link:*`, `crawl:*` trỏ trang demo bị gỡ: **18** id ở baseline đợt 1 (12 blog demo + 6 `/san-pham/ghe`, `/san-pham/ban-ghe-ngoai-troi/…`), liệt kê nguyên id vào `ledger-dynamic-removed.json` | Bỏ (trang demo/Sanity bị gỡ, brief §1) | mỗi URL trong ledger phải trả 404 hoặc 301 tới trang thật ở site mới (test `tests/dist` + `prod-redirect:*`) | <!-- Fable: 18 not 21 -->
| `CRAWL_LIMIT = 40`, `depth < 2` (`home-navigation.mjs:11,199`) | Thay (chặt hơn) | giới hạn crawl ≥ số URL sitemap + 10, độ sâu 3 → 29 trang sản phẩm đều được crawl (`crawl:*` mỗi trang) | <!-- Fable: crawl coverage -->
| Check có điều kiện (`home-featured-product` khi `fCards.length`, `header-dropdown:*` khi dropdown hiện, `catalog-product-from-category` khi có card) | Thay (chặt hơn) | không tìm thấy phần tử → ghi check **fail** (`precondition`), không bỏ lặng lẽ |
| — | Thêm | `catalog-url-set`: tập link sản phẩm thu được khi đi qua 4 trang danh mục = tập từ `node scripts/catalog.mjs urls` (Astra 2) |
| — | Thêm | `catalog-no-supplier-codes`: mọi trang sản phẩm đã thăm không chứa `/\b(BQ|BTD|HL|PAK)\b|Sao chép|caming/i` |
| — | Thêm bước prove `static-build` | `env -u PANCAKE_POS_SHOP_API_KEY pnpm build && pnpm test:dist` (exit ghi vào `prove.json`) |
| Exit `prove` (`bin/verify.mjs:289-290` bỏ qua `staticCheck`) | Thay (chặt hơn) | exit 1 nếu `static-check` hoặc `static-build` fail | <!-- Red Team: prove exit -->
| `contact-*`, `newsletter-*`, `no-real-lead-egress` | Giữ ở đợt 2 | Đổi ở đợt lead (phase 09) |

### Bổ sung theo đề Fable đợt 2 (B1–B7, `reports/fable-acceptance-dot2.md`)

| Check | Xử lý | Check mới / lý do |
|---|---|---|
| `crawl:*` khử trùng | Thay (lý do) | Crawl thăm mỗi trang một lần theo pathname chuẩn hoá (bỏ query, bỏ `/` cuối): 29 trang sản phẩm link `/lien-he?san-pham=<slug>`, giữ query thì ăn hết ngân sách crawl (Fable B2). Id `link:*` vẫn giữ query |
| `CRAWL_LIMIT`, `depth` | Thay (chặt hơn) | 60 trang (≥ 37 URL sitemap + 10), độ sâu 3 |
| — | Thêm | `crawl-complete` (bug): hàng đợi rỗng khi dừng và tập crawl chứa đủ 37 đường dẫn (29 sản phẩm từ `scripts/catalog.mjs urls`, hub, 4 danh mục, `/bo-suu-tap`, `/lien-he`, `/blog`) |
| `catalog-category-real-products` | Thay (chặt hơn, B5) | `bug`; tập tên `#product-grid h3` = tập `title` của danh mục trong `model-map.ts`, và `[data-product-count]` = số đó |
| — | Thêm | `no-pos-egress` (bug): mock không nhận request nào có path bắt đầu `/pos` |
| 7 nhánh có điều kiện (`dropVisible`, `mOpen`, `tabHrefs`, `firstCard`, `cards`, trang chi tiết trước CTA, `fCards`) | Thay (chặt hơn) | thiếu phần tử → ghi đúng id đó `pass:false`, `precondition` |
| Thứ tự bước `prove` | Thay (hạ tầng) | `static-check`, `static-build` chạy sau `cleanup` (không để `astro build` chạy chung thư mục với `astro dev`); `prove.json` thêm `staticBuild`; exit 0 chỉ khi mọi feature + `staticCheck` + `staticBuild` pass; `VERIFY_SKIP_STATIC=1` → exit 1 |
| `LEAD_HOST_PATTERNS` Pancake | Thay (chặt hơn plan, B6) | `(^|\.)pages\.fm$` (không chỉ `pos.pages.fm`) + `pancake.(vn|biz)` trừ `content.pancake.vn` |
| Ghi sang sổ đợt 5 (phase 09) | — | dòng cho `catalog-product-contact-cta` (CTA đổi thành form ngắn); `newsletter-*` là "xoá có lý do" |

Hạ tầng (không phải check): `bin/verify.mjs` launch đặt `CATALOG_SOURCE=snapshot`, `PANCAKE_POS_BASE_URL=http://127.0.0.1:<mock>/pos`, `PANCAKE_POS_SHOP_API_KEY=KEY-CANARY-HARNESS` (ghim canary, không thừa hưởng env shell; POS thật không bao giờ được gọi); doctor/ready không còn nói Sanity; `lib/config.mjs` `EXTERNAL_READ_ALLOW` bỏ `cdn.sanity.io`, thêm **đúng** `content.pancake.vn`, **chỉ GET, chỉ resourceType image** (nới có chủ đích, Fable đồng ý có điều kiện); `LEAD_HOST_PATTERNS` `/pancake/i` → `/(^|\.)pos\.pages\.fm$/i` + `/(^|\.)pancake\.(vn|biz)$/i` trừ `content.pancake.vn`; `VERIFY_SKIP_STATIC=1` làm cổng fail (không tính "not run"); `SKILL.md`, `features/*.md` cập nhật Gotchas.

## Files
Modify: `.cursor/skills/verify-noithatminhphuc/{bin/verify.mjs,lib/config.mjs,lib/browser.mjs,drives/home-navigation.mjs,drives/product-catalog.mjs,SKILL.md,features/*.md}`. Create: `scripts/catalog.mjs urls` (subcommand).

## Tests Before
Baseline: `prove` trên HEAD đợt 1 → lưu `.../ban-gon/dot-1/<run>/` (danh sách id pass). Sau phase 04–05 chạy `prove` trước khi sửa harness → đỏ ở các id "Thay" (bằng chứng check cũ không còn hợp).

## Tests After
`prove` exit 0; jq: (a) 0 `bug`/`precondition` fail; (b) **id cố định** (không có `:` động) pass ở baseline đợt 1 còn pass hoặc có dòng "Thay" trỏ id mới đang pass; (c) **id động** (`link:*`, `crawl:*`, `prod-redirect:*`): tập hiện tại ⊇ tập kỳ vọng = (URL sitemap ∪ link menu/footer ∪ redirect) và mọi id baseline vắng mặt nằm trong `ledger-dynamic-removed.json`; (d) `catalog-url-set`, `catalog-no-supplier-codes`, `static-build` có mặt và pass. Không dùng tổng số check làm cổng (29 trang mới che được check mất). <!-- Red Team: gate split -->

## Risk
Harness chạy `astro dev` (không phải `.vercel/output`) → hành vi production (redirect/CSP) vẫn là "stand-in limit"; bước `static-build` bù phần dist.
