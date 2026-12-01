---
phase: 10
title: "Rebuild: webhook POS, cron, đo đổi giá"
status: pending
priority: P1
effort: "chưa ước"
dependencies: [4, 5, 6]
---

# Phase 10: Rebuild khi POS đổi + cron + cảnh báo build FAIL + cập nhật mốc + đo đổi giá → live

## Goal
Đổi giá trên POS → giá mới trên live không cần người; build bị chốt chặn FAIL thì có người biết trong ngày; đo thật thời gian đổi giá → live ngay sau cutover (Astra 2).

## Thiết kế (không cần kho lead → đợt này base thẳng vào đợt cutover) <!-- Red Team: wave order -->
- `src/pages/api/pos-webhook.ts`: header bí mật tĩnh `POS_WEBHOOK_SECRET` qua `secret-auth.ts` (thiếu/ngắn → 503; sai → 401; POS không ký HMAC — researcher-01 §4) → loại `products` → **luôn** gọi `VERCEL_DEPLOY_HOOK_URL` (Deploy Hook tự huỷ build trùng, trần 60/giờ/project; không chặn ở đầu khoảng nên không nuốt lần đổi giá sau). Không log URL hook. <!-- Red Team: debounce -->
- `vercel.json` cron `0 20 * * *` (03:00 VN) → `/api/rebuild-cron` (Bearer `CRON_SECRET`) → Deploy Hook; trên Pro thêm cron `*/15` chỉ kiểm độ tươi.
- Build xuất `/build-info.json` `{ builtAt, catalogFetchedAt, catalogHash, models: [{slug, priceFrom}] }` và `/catalog-public.json` (đúng format snapshot phase 03: tên đã chuẩn hoá, không mã nhà cung cấp, không `display_id`, không giá nhập/sỉ/tồn).
- Baseline ngưỡng mềm: build production đọc `https://www.noithatminhphuc.com/build-info.json` (bản live) làm mốc; không đọc được → snapshot commit.
- Cảnh báo: cron độ tươi đọc `build-info.json` live; `catalogFetchedAt` cũ > 26 giờ → Telegram "build catalog không lên live — kiểm log Vercel" (bắt build FAIL do chốt chặn). <!-- Red Team: silent FAIL -->
- Cập nhật mốc snapshot: GitHub Actions tuần `.github/workflows/catalog-snapshot.yml` tải `/catalog-public.json` từ live (**không cần key**), so `variations` (bỏ qua meta) → khác thì mở PR; không tự merge (Astra 3). Biến thể chưa map làm build FAIL thì live không đổi nên Action không thấy tên mới; đường báo là cảnh báo độ tươi ở trên (kèm link log Vercel có tên chuẩn hoá bị từ chối) → người thêm alias qua PR. <!-- Red Team: key in CI -->
- Đo: `scripts/measure-price-to-live.mjs --url <trang> --expect-price <giá> --t0 <ISO lúc lưu trên POS>` poll mỗi 15 s tới khi `data-price-from` = giá mới → in phút. Chạy ≥ 3 mẫu + 1 lần POS lỗi (bản cũ còn live). Mục tiêu webhook ≤ 5 phút, cron ≤ 24 h — chưa đo.
- Thứ tự deploy (Q15): merge đợt cutover và đợt này liền nhau; đo ngay trên live; không đạt → Vercel Instant Rollback về deployment trước, ghi số đo.

## Files
Create: `src/pages/api/{pos-webhook,rebuild-cron,freshness-cron}.ts`, `src/pages/build-info.json.ts`, `src/pages/catalog-public.json.ts` (prerender), `src/lib/rebuild/trigger.ts`, `src/lib/notify/telegram-alert.ts` (gửi cảnh báo vận hành, dùng lại ở phase 08), `.github/workflows/catalog-snapshot.yml`, `scripts/measure-price-to-live.mjs`, `tests/rebuild-*.test.mjs`. Nếu `src/lib/http/secret-auth.ts` chưa có (đợt lead đi sau) thì tạo ở đây kèm test. Modify: `vercel.json`, `src/lib/catalog/source.ts` (baseline từ build-info live).

## Tests Before
Webhook: env secret trống → 503; sai → 401; sai độ dài → 401; đúng + `products` → hook mock nhận 1 lần; 2 webhook liên tiếp → hook nhận 2 lần (build sau chạy sau lần đổi thứ 2); `variations_warehouses` → 204 không gọi hook. Cron: thiếu Bearer → 401. `build-info.json` + `catalog-public.json` không chứa key canary, `CANARY-SENSITIVE`, `\b(BQ|BTD|HL|PAK)\b`. Độ tươi: build-info 27 giờ → 1 cảnh báo; 2 giờ → 0. Baseline: build-info live lấy được → dùng nó; 404 → snapshot. Đo-script: server giả đổi giá sau 3 s → in ≈ 3 s, exit 0; timeout → exit 1.

## Tests After
`pnpm test` 0; build 0; `pnpm test:dist` 0; prove 0. Đo thật chỉ sau A8 (webhook) + A9 (Deploy Hook) + mẫu đổi giá thử anh chọn.

## Risk
- Shop có thể chỉ một `webhook_url` → bật có thể đè tích hợp đang dùng (kiểm trước, A8).
- Chưa rõ webhook bắn khi chỉ đổi giá → nếu không, cron Pro mỗi 15–60 phút so `catalogHash` (cần key ở runtime production — đã có cho build).
