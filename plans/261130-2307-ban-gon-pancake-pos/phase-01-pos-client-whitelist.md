---
phase: 1
title: "Đọc POS + whitelist"
status: done
priority: P1
effort: "chưa ước"
dependencies: []
---

# Phase 01: Đọc Pancake POS + whitelist field

## Goal
Thư viện thuần đọc toàn bộ variation từ POS Open API (phân trang ổn định, timeout, retry, không lộ key) và chiếu về bản ghi whitelist — không giá nhập/sỉ/tồn/nhà cung cấp.

## Context
- Endpoint: `GET {base}/shops/{shopId}/products/variations?page_size=100&page_number=N&api_key=<key>` (brief §1). Response `data[]`, `total_entries`, `total_pages` (researcher-01 §1).
- Shape (researcher-01:50-73): variation có `id`, `display_id`, `product_id`, `fields[] {id,name,value}`, `images[]` (URL), `retail_price`, `is_hidden`, `is_locked`, `updated_at`; **tên và danh mục nằm trong object lồng `product`** (`product.name`, `product.categories`, `product.is_published`); `is_removed` chỉ có trong schema, ví dụ list không có. <!-- Red Team: shape POS -->
- Tiền (Fable C6): docs ghi `GET {base}/shops` trả `{shops:[{id: số nguyên, …}]}` và ví dụ danh sách **không** có `currency`; `GET {base}/shops/{id}` trả `shop.currency` nhưng có thể cần quyền cấu hình. `fetchShopCurrency`: thử `/shops/{id}` rồi `/shops` (khớp `String(id) === shopId`); `VND`→1, `VND100`→100; không có `currency` hoặc giá trị khác → lỗi cấu hình, **không** mặc định VND. Đường tường minh: env `PANCAKE_POS_CURRENCY=VND|VND100` (anh xác nhận ở lần đọc A3) thay cho gọi API. Ghim excerpt `/shops` và `/shops/{id}` từ docs vào fixture. <!-- Fable C6 -->
- Trường nhạy cảm có trong response (spike dòng 10): `average_imported_price`, `last_imported_price`, `total_purchase_price`, `wholesale_price`, `remain_quantity`, `supplier`, `variations_warehouses`.

## Files
- Create: `src/lib/catalog/types.ts`.
- Create: `src/lib/catalog/pos-base-url.ts` — `resolvePosBaseUrl(raw)`: chỉ nhận `https://pos.pages.fm/api/v1` (mặc định) hoặc `http://` loopback (`127.0.0.1`, `localhost`, `[::1]`); khác → lỗi cấu hình (tiền lệ `src/lib/lead-endpoint.ts`). <!-- Red Team: base URL exfil -->
- Create: `src/lib/catalog/pos-client.ts` — `fetchShopCurrency(opts)`, `fetchAllVariations(opts)`; `PosFetchError { page, status, reason }`: **không** giữ `cause` gốc, không URL, không key; fetch luôn `redirect: 'manual'`, 3xx/`opaqueredirect` → lỗi `redirect` không retry (Fable A3). <!-- Red Team: canary -->
- Create: `src/lib/catalog/projection.ts` — `projectVariation(raw, { currencyDivisor })` → `CatalogVariation { id, productId, name (= raw.product.name), retailPrice, fields: {name,value}[], images: string[], isHidden, isLocked, isRemoved }`.
- Create: `tests/fixtures/pos/openapi-variation-excerpt.json` — ví dụ response **nguyên văn** từ docs official (researcher-01 nguồn `product.md`), ghi URL nguồn trong file README cạnh fixture.
- Create: `tests/fixtures/pos/pos-variations-2026-12-01.tsv` (chép TSV spike vào repo, không trỏ ra ngoài), `tests/fixtures/pos/variations-tsv-2026-12-01.json` + `tests/fixtures/pos/build-fixture-from-tsv.mjs` — 101 bản ghi dựng từ TSV **theo đúng shape của excerpt** (tên vào `product.name`), id `fx-<n>`, ảnh `https://content.pancake.vn/fixture/<n>.jpg`, mỗi bản ghi mang các trường nhạy cảm giá trị `CANARY-SENSITIVE-<n>`. README: fixture, không phải snapshot POS, không được xuất bản.
- Create: `tests/catalog-pos-client.test.mjs`, `tests/catalog-projection.test.mjs`.
- Modify: `tsconfig.json` — `"erasableSyntaxOnly": true` (Node type stripping không biên dịch enum/parameter property); `allowImportingTsExtensions` nếu `astro check` từ chối import `.ts`. <!-- Red Team: TS stripping -->

## Tests Before (viết trước, phải đỏ)
1. Phân trang: fetch giả 2 trang (100 + 1), `total_entries=101` → 101 bản ghi, gọi đúng `page_number=1,2`.
2. Tổng lệch hoặc **id trùng** (trang 2 lặp 1 id trang 1, tổng vẫn 101) → đọc lại toàn bộ tối đa 2 lần → vẫn lệch → `PosFetchError('unstable-pagination')`. <!-- Red Team: pagination drift -->
3. 503/429/lỗi mạng rồi 200 → thành công: 1 lần gọi + tối đa 3 lần retry, backoff có trần, `sleep` và `timeoutMs` tiêm được (test không chờ thật); 4 lần 503 liên tiếp → throw. 401/403/404 → throw ngay.
4. Timeout (fetch treo) → abort theo `timeoutMs` → retry → throw.
5. 3xx → lỗi `redirect`, không retry, không gửi tới `Location` (Fable A3: test 2 server loopback thật).
6. Key canary `KEY-CANARY-123`: fetch giả ném `TypeError('fetch failed ' + url, { cause: new Error(url) })`; canary không có trong `util.inspect(err, { depth: null })`, `err.stack`, `JSON.stringify(err)` và mọi dòng logger tiêm vào. <!-- Red Team: canary -->
7. `resolvePosBaseUrl`: mặc định → host thật; `http://127.0.0.1:9/x` OK; `http://evil.test`, `https://pos.pages.fm.evil.test`, `ftp://…` → lỗi.
8. `fetchShopCurrency` trên excerpt docs: `/shops/{id}` có `currency: 'VND'`→1, `'VND100'`→100, `'USD'`→lỗi cấu hình; `/shops/{id}` 403 + `/shops` không có `currency` → lỗi cấu hình (không mặc định); `PANCAKE_POS_CURRENCY=VND` → 1, không gọi mạng; id so bằng `String()`.
9. Projection: (a) trên excerpt docs: lấy `name` từ `product.name`; `is_removed` vắng → `isRemoved=false`. (b) trên **fixture TSV có canary** (đối chứng dương: `JSON.stringify(raw)` CÓ `CANARY-SENSITIVE`) → `JSON.stringify(projectVariation(raw))` KHÔNG có; `Object.keys(projected)` **bằng đúng** tập whitelist. (c) `currencyDivisor=100` chia giá; `retail_price` thiếu/không số → `null` (guard xử lý). <!-- Fable C2 -->

## Refactor
Không đụng code có sẵn.

## Steps
0. `pnpm install --frozen-lockfile` + `(cd .cursor/skills/verify-noithatminhphuc && npm ci)` nếu thiếu (không sửa `package.json` vì việc này). <!-- Red Team: node_modules -->
1. Fixture + test 1–9 (đỏ). 2. `pos-base-url.ts`. 3. `pos-client.ts` (`fetchImpl` tiêm được; URL chỉ dựng trong hàm). 4. `projection.ts`.

## Tests After
`pnpm test` → 0 (test mới + 2 test cũ). `pnpm run check` → 0 lỗi.

## Regression gate
`pnpm test; pnpm run check` exit 0; `git diff --quiet 901cbe0c...HEAD -- src/pages src/components src/layouts .cursor; echo diff=$?` → `diff=0`. <!-- Red Team: git diff gate -->

## Risk
- Shape thật có thể khác ví dụ docs → lần đọc có key (A3) đối chiếu; sai thì guard FAIL `missing-field`, không xuất bản. Rollback: xoá `src/lib/catalog/`.
