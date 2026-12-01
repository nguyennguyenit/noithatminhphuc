---
phase: 4
title: "Cutover trang tĩnh, bỏ Sanity"
status: pending
priority: P1
effort: "chưa ước"
dependencies: [3]
---

# Phase 04: Trang tĩnh từ catalog, bỏ Sanity, domain www, gỡ nội dung bịa

## Goal
Mọi trang catalog prerender từ `loadCatalog` (phase 03); xoá Sanity khỏi code/deps; `site` = `https://www.noithatminhphuc.com`; không còn cam kết/nội dung template không có thật.

## Tiền điều kiện (chặn đợt 2)
- A3: một lần đọc POS có key (anh gật, chạy trên Mac mini) → `node scripts/catalog.mjs snapshot --out src/data/catalog-snapshot.json --first-snapshot` (chưa có mốc nên bắt buộc `--first-snapshot`; CLI tự tạo `src/data/`; đối chiếu dòng `price <slug> <giá>` với TSV spike trước khi commit); commit snapshot (whitelist). Không có → đợt 2 không bắt đầu (fixture có id/ảnh giả, không được xuất bản).
- Q3 (sơ đồ URL) và Q2 (quy tắc gom) giữ mặc định hoặc anh đổi trước khi ghim slug lên live.

## Sơ đồ URL (mặc định Q3)
`/` H1 trang chủ "Bàn ghế cafe Minh Phúc" (khớp check `home-load` mới) · `/san-pham/` hub H1 "Bàn ghế cafe" · `/san-pham/{ghe-cafe|ban-cafe|xe-quay-cafe|phu-kien}/` · `/san-pham/<danh-mục>/<slug>/` · `/bo-suu-tap` (danh sách 4 danh mục; giữ vì menu) · `/blog` (empty-state thật, không bài giả, `noindex` tới đợt blog) · `/lien-he` (giữ SSR + form hiện có tới đợt lead). <!-- Red Team: home H1 -->
Redirect 301 (`vercel.json`): `/san-pham/ghe` → `/san-pham/ghe-cafe/`; `/san-pham/ban-ghe-ngoai-troi/:path*` → `/san-pham/`; `/studio/:path*` → `/`. `.vn` → `.com` chỉ khi anh xác nhận sở hữu (Q8).

## Files
- Modify: `astro.config.mjs` (bỏ `@sanity/astro`, `site` www, sitemap filter), `package.json` (bỏ `@sanity/*`, `sanity`, `@portabletext/react`, `astro-portabletext`; bỏ `@astrojs/react`/`react*` nếu `grep -rE "\.(tsx|jsx)|client:" src` = 0; thêm `catalog:check`, `test:build` = `node --test --test-concurrency=1 tests/build/`, `test:dist` = `node --test tests/dist/`), `vercel.json` (redirect + **CSP chốt duy nhất** cho mọi đợt: bỏ host Sanity và `'unsafe-eval'`; `script-src 'self' 'unsafe-inline' https://www.googletagmanager.com`; `connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com`; `img-src 'self' data: https://content.pancake.vn https://*.google-analytics.com`), `public/robots.txt` (Sitemap www). <!-- Red Team: CSP -->
- Create: `src/lib/catalog/build-catalog.ts` — promise nhớ một lần mỗi process build: `loadCatalog → groupCatalog → checkCatalog`; lỗi → throw (Astro build exit ≠ 0).
- Modify: `src/pages/index.astro`, `src/pages/san-pham/index.astro`, `src/pages/san-pham/[category].astro`, `src/pages/san-pham/[category]/[slug].astro`, `src/pages/bo-suu-tap.astro`, `src/pages/blog/index.astro`, `src/pages/blog/[slug].astro` (bỏ trang slug giả; 404 tới đợt blog), `src/lib/navigation.ts` (danh mục từ taxonomy, không fetch), components `home/*`, `product/*`, `layout/Header.astro`, `layout/Footer.astro`, `layouts/BaseLayout.astro`.
- Delete: `src/lib/sanity.ts`, `src/lib/queries.ts`, `src/sanity/**`, `sanity.config.ts`, `TestimonialsSection.astro` (testimonial mẫu).
- Create: `tests/build/catalog-build-fail.test.mjs` (chạy `astro build` thật, **tuần tự**, trên bản sao repo ở thư mục tạm vì adapter ghi `.vercel/output` theo root), `tests/dist/dist-catalog.test.mjs`, `tests/dist/dist-csp.test.mjs`, `src/lib/seo/json-ld-escape.ts` (`jsonLd(obj)` thay `<` bằng `\u003c`). Test `dist` **không** nằm trong glob `pnpm test`; đọc HTML từ `.vercel/output/static/` và kiểm `build-info`/mtime để chặn `dist` cũ. <!-- Red Team: dist tests -->

## Gỡ nội dung bịa (Fable §8)
"Bảo hành 5 năm", "giao hàng miễn phí"/"miễn phí toàn quốc", "gỗ thật 100%", "10 năm kinh nghiệm", testimonial mẫu, sản phẩm/bài demo (`index.astro:28,82-83,140-151`, `WhyChooseUsSection.astro:6-12`, `Footer.astro:51`, `BaseLayout.astro:15`, `[slug].astro:213-219`, `AboutIntroSection.astro:36-56`). Trước khi sửa: `grep -rniE "bảo hành [0-9]+ năm|miễn phí|gỗ thật|[0-9]+ năm kinh nghiệm|khách hàng hài lòng" src` lưu làm danh sách phải về 0 (trừ câu chính sách thật ở đợt chính sách). Chỉ giữ câu có thật (hotline/Zalo 0799169486). 3 địa chỉ + giờ ở `lien-he.astro:14-36` không rõ nguồn → ẩn tới khi anh xác nhận (Q6). <!-- Red Team: regex misses -->

## Trang sản phẩm
H1 tên mẫu; ảnh POS (`<img>` có `width/height`, `loading="lazy"` trừ ảnh đầu); "Giá từ X đ" (`data-price-from`); bảng lựa chọn (nhãn, giá); breadcrumb; nút "Liên hệ đặt hàng" → `/lien-he?san-pham=<slug>` (đợt lead đổi sang form ngắn); nút Zalo `https://zalo.me/0799169486`. Không hiện tồn kho, mã nhà cung cấp.

## Tests Before (đỏ trước)
1. `tests/build/catalog-build-fail`: `CATALOG_SOURCE=live` + mock POS 500 → `astro build` exit ≠ 0; mock rỗng → ≠ 0; tên lạ → ≠ 0; snapshot hợp lệ → 0. stdout+stderr build không chứa key canary. Build với `PANCAKE_POS_SHOP_API_KEY=KEY-CANARY-123 TELEGRAM_BOT_TOKEN=TG-CANARY CATALOG_SOURCE=snapshot` → `grep -r CANARY .vercel/output build.log` = 0. <!-- Red Team: canary build -->
2. `tests/dist/dist-catalog`: tập `.vercel/output/static/san-pham/*/*/index.html` = tập `category/slug` từ map (29); mỗi trang có `data-price-from` = `priceFrom`; grep **không phân biệt hoa thường** toàn bộ static không có `cdn\.sanity\.io|noithatminhphuc\.vn|\b(BQ|BTD|HL|PAK)\b|Sao chép|caming|bảo hành [0-9]+ năm|miễn phí|gỗ thật|năm kinh nghiệm` (trừ trang chính sách thật: chỉ cho `bảo hành 1 năm`). Test regex chạy trước trên chính các câu bịa đang có trong repo (phải bắt được).
3. `grep -rEi "sanity" src astro.config.mjs package.json` = 0. `dist-csp`: CSP trong `vercel.json` không có `unsafe-eval`, không host Sanity, có host GA4 ở `connect-src`. JSON-LD với tên chứa `</script>` → HTML không đóng thẻ sớm.

## Steps
1. Test 1–3. 2. `build-catalog.ts`; giữ `build` = `astro check && astro build` (guard chạy trong build qua `getStaticPaths`, không gọi POS hai lần). 3. Trang + nav từ taxonomy. 4. Bỏ Sanity + deps (`pnpm install` cập nhật lockfile). 5. Gỡ nội dung bịa. 6. Redirect/CSP/robots.

## Tests After
`pnpm test` 0; `pnpm test:build` 0; `pnpm run check` 0; `env -u PANCAKE_POS_SHOP_API_KEY pnpm build` 0 rồi `pnpm test:dist` 0.

## Regression gate
Lệnh prove chung + cổng verify (phase 06 phải xong trong cùng đợt).

## Risk
- Ảnh hotlink `content.pancake.vn` (sale xoá ảnh → ảnh gãy; Lighthouse ảnh lớn). Phương án sau: tải ảnh về lúc build. Rollback: revert đợt 2 (Sanity vẫn ở base).
- Live build cần key Production + Pro (A1, A4).
