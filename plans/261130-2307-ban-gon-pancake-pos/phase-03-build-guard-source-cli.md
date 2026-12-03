---
phase: 3
title: "Chốt chặn build, nguồn catalog, CLI"
status: done
priority: P1
effort: "chưa ước"
dependencies: [1, 2]
---

# Phase 03: Chốt chặn build, chính sách nguồn catalog, snapshot, CLI `catalog`

## Goal
Một chỗ quyết định catalog lấy từ đâu, so với mốc nào và khi nào build phải FAIL; CLI chạy được không cần key (snapshot/fixture) và với POS mock; snapshot chỉ chứa field công khai, ổn định từng byte.

## Chính sách nguồn (mặc định brief §4 + Fable §3)
| Điều kiện | Nguồn | Lỗi thì |
|---|---|---|
| `CATALOG_SOURCE=live` | POS live (cần key) | FAIL |
| `CATALOG_SOURCE=snapshot` | snapshot commit (cờ tường minh; production in cảnh báo) — cũng là **đường thoát hotfix** khi POS hỏng mà cần deploy code | FAIL nếu snapshot thiếu/hỏng |
| không đặt, `VERCEL_ENV=production` | POS live | FAIL, **không** tự rơi về snapshot |
| không đặt, còn lại (dev, CI, preview) | snapshot | FAIL nếu snapshot thiếu/hỏng |

Key chỉ ở env **Production**. Live thiếu key → exit 2.

## Snapshot = projection công khai (không cần key để cập nhật) <!-- Red Team: key in CI, Fable §3 -->
- `catalog-snapshot.json`: `{ schemaVersion, currency, totalEntries, variations: [{ id, name: normalizeName(...), retailPrice, fields, images }] }` — **chỉ variation đang bán** (bỏ `productId` và 3 cờ: format này sẽ công khai ở `/catalog-public.json`, không lộ tên/giá hàng ẩn/khoá), sắp theo `id`, JSON ổn định. **Tên đã chuẩn hoá** (không mã nhà cung cấp, không `display_id`) — bảng map khoá theo tên chuẩn hoá nên vẫn gom lại được; `normalizeName` idempotent (test). <!-- Fable C7 -->
- `catalog-snapshot.meta.json`: `{ fetchedAt }` tách riêng → snapshot byte-ổn định; cảnh báo cũ dùng meta. <!-- Red Team: fetchedAt -->
- Build production xuất cùng format ở `/catalog-public.json` (phase 10) → job tuần cập nhật snapshot không cần key.

## Mốc so (baseline) <!-- Red Team: no baseline in đợt 1 -->
- CLI/guard nhận `baseline` tường minh: `--baseline <path>` (mặc định `src/data/catalog-snapshot.json`). Thiếu file baseline ở chế độ live → exit 2, trừ khi `--first-snapshot` (chỉ chạy lớp cứng, in giá từng mẫu để người đối chiếu với TSV spike trước khi commit — lần A3).
- Đợt 1 chưa có snapshot thật: test dùng `tests/fixtures/pos/snapshot-fixture.json` = `serializeSnapshot(project(fixture TSV))`. Không tạo `src/data/` ở đợt 1; script `catalog:check` thêm ở phase 04.
- Từ phase 10: baseline ngưỡng mềm = `/build-info.json` của bản live gần nhất (có `priceFrom` từng mẫu) khi lấy được, nếu không thì snapshot — tránh trôi mốc.

## Chốt chặn (`guard.ts`), lỗi nào cũng FAIL
- Lớp cứng: rỗng; thiếu field bắt buộc (`id`, `name`, `retailPrice` số > 0, ≥ 1 ảnh) ở variation đang bán; `unmapped.length > 0` (in tên chuẩn hoá); **mọi mẫu còn trong bảng map phải có ≥ 1 variation đang bán** (`model-missing`) — gỡ mẫu = PR xoá khỏi map kèm redirect, nên không phụ thuộc baseline. (`total-mismatch`/`unstable-pagination` thuộc client → exit 2.) <!-- Fable non-blocking: model-missing -->
- Lớp mềm: số variation đang bán < 80% baseline; `priceFrom` của mẫu lệch > 30% so baseline hoặc < 10.000 đ. Ngưỡng là mặc định Q4.
- "Đang bán" = không `isRemoved`, không `isHidden`, không `isLocked`. `product.is_published` (trạng thái StoreCake) **không** dùng để lọc (Q17).

## Files
- Create: `src/lib/catalog/{guard,source,snapshot,public-urls}.ts`; `scripts/catalog.mjs` — `check [--snapshot p] [--baseline p] [--first-snapshot]`, `snapshot --out p` (live; ghi `p` + `p.meta.json`), `urls [--snapshot p]` (in URL công khai `/san-pham/<cat>/<slug>/` theo map + snapshot; dùng ở phase 06). Exit: 0 ok · 1 guard FAIL · 2 cấu hình/lỗi fetch. Env: `PANCAKE_POS_SHOP_API_KEY`, `PANCAKE_POS_SHOP_ID` (mặc định `407195186`), `PANCAKE_POS_BASE_URL` (qua `resolvePosBaseUrl`), `PANCAKE_POS_CURRENCY` (tuỳ chọn), `CATALOG_SOURCE`, `VERCEL_ENV`. Lib thuần trong `src/lib/catalog/`; IO (fs, process, argv) chỉ ở `scripts/` và `source.ts` nhận hàm đọc file tiêm vào.
- Create: `tests/helpers/mock-pos-server.mjs` (loopback; fixture; chế độ: 500, rỗng, thiếu field, tên lạ, treo, id trùng, **xáo thứ tự**; ghi lại query nhận được), `tests/helpers/spawn-catalog-cli.mjs` (spawn CLI với env tường minh, **từ chối** nếu `PANCAKE_POS_BASE_URL` không phải loopback → không bao giờ chạm POS thật), `tests/fixtures/pos/snapshot-fixture.json`, `tests/catalog-{guard,source,snapshot,cli}.test.mjs`. <!-- Fable C4 -->

## Tests Before (đỏ trước)
1. `resolveCatalogSource` đủ 4 dòng bảng + `VERCEL_ENV=preview` → snapshot; production thiếu key → lỗi cấu hình.
2. Guard từng mã: empty, missing-field (từng field), unmapped, model-missing, variation-drop (79% FAIL, 80% OK), price-jump (>30% FAIL, đúng 30% OK), price-too-low (9.999 FAIL). Fixture so `snapshot-fixture` → ok.
3. CLI `check` với mock POS (spawn với env **khai báo tường minh** `{PATH, HOME, CATALOG_SOURCE:'live', PANCAKE_POS_SHOP_API_KEY:'KEY-CANARY-123', PANCAKE_POS_BASE_URL:'http://127.0.0.1:<port>', ...}` — không kế thừa `process.env`): fixture → 0; 500 → 2; rỗng → 1; thiếu `retail_price` → 1; tên lạ → 1 và stdout có tên lạ; thiếu baseline → 2; thiếu baseline + `--first-snapshot` → 0. <!-- Red Team: env inheritance -->
4. `PANCAKE_POS_BASE_URL=http://0.0.0.0:<port mock>` (host không loopback nhưng tới được mock) → exit 2 với mã lỗi cấu hình `pos-base-url` trong stderr, và mock ghi nhận **0** request. <!-- Fable C3 -->
5. Canary: lần chạy thành công phải thấy mock nhận query `api_key=KEY-CANARY-123` (đối chứng dương: key thật sự được dùng); stdout + stderr mọi lần chạy không chứa `KEY-CANARY-123`; file snapshot + meta không chứa canary, `CANARY-SENSITIVE`, `\b(BQ|BTD|HL|PAK)\b`, `Sao chép`, và không có variation ẩn/khoá của fixture. <!-- Fable C4, C7 -->
6. `snapshot --out` hai lần với mock **xáo thứ tự** bản ghi và clock tiêm khác nhau → `catalog-snapshot.json` byte giống nhau; meta khác. <!-- Fable C7 -->
7. Production không cờ, POS 500, snapshot hợp lệ có mặt → exit 2 (không rơi về snapshot).
8. `normalizeName(normalizeName(x)) === normalizeName(x)` cho cả 101 tên; group trên snapshot-fixture = group trên fixture thô (29 mẫu, cùng giá).

## Tests After
`pnpm test` → 0 (ghi số test pass/fail thật); `pnpm run check` → 0; `pnpm build` → 0 (trang chưa đổi); `prove` → 0. Ghi rõ trong báo cáo: prove xanh ở đợt 1 chỉ chứng minh **không hồi quy**; chốt chặn mới ở mức thư viện + CLI, chưa nằm trong `astro build` (gắn ở phase 04). <!-- Fable §4 -->

## Regression gate (cổng đợt 1)
```bash
pnpm test; echo test=$?; pnpm run check; echo check=$?
env -u PANCAKE_POS_SHOP_API_KEY pnpm build; echo build=$?; rm -rf dist .vercel/output
git diff --quiet 901cbe0c...HEAD -- src/pages src/components src/layouts .cursor; echo diff=$?   # 0
E=/Users/plateau/orca/verify-evidence/noithatminhphuc/ban-gon/dot-1
VERIFY_EVIDENCE_DIR=$E node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs prove; echo prove=$?   # 0
R=$(ls -d $E/2*/ | tail -1); jq -e '.harnessCompleted and .staticCheck=="pass" and ([.features[]]|all(.=="pass"))' $R/prove.json; echo gate=$?   # 0
```
(`staticCheck` là chuỗi; không chạy với `VERIFY_SKIP_STATIC=1` — "not run" không được tính là pass.) <!-- Fable C1 -->

## Risk
- Ngưỡng mềm chặn đổi giá thật lớn → người cập nhật mốc qua PR, hoặc đường thoát `CATALOG_SOURCE=snapshot`. Build FAIL phải có người biết: cảnh báo Telegram ở phase 10.
- Snapshot thật cần một lần đọc có key (A3) — chặn đợt 2, không chặn đợt 1.
