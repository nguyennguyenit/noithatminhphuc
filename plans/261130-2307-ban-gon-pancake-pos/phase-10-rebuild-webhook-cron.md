---
phase: 10
title: "Rebuild: webhook POS, cron, đo đổi giá"
status: in-progress
priority: P1
effort: "chưa ước"
dependencies: [4, 5, 6]
---

# Phase 10: Rebuild khi POS đổi + cron + cảnh báo build FAIL + cập nhật mốc + đo đổi giá → live

## Goal
Đổi giá trên POS → giá mới trên live không cần người; build bị chốt chặn FAIL thì có người biết trong ngày; đo thật thời gian đổi giá → live ngay sau cutover (Astra 2).

Đề nghiệm thu: [reports/fable-acceptance-dot3.md](./reports/fable-acceptance-dot3.md) (D1–D21, Fable COUNSEL). Ngã rẽ 1–8 áp mặc định Fable khuyên (Phương Hoa chọn, chưa phải anh duyệt).

## Thiết kế (không cần kho lead → đợt này base thẳng vào đợt cutover) <!-- Red Team: wave order -->
- Commit đầu nhánh (D1): đưa `tests/dist/*` đợt 2 vào git (`.gitignore` `dist/` → `/dist/`); chống xanh rỗng ở repo, harness, cổng (D2, D19).
- `src/pages/api/pos-webhook.ts`: header bí mật tĩnh `x-pos-webhook-secret` = `POS_WEBHOOK_SECRET` qua `secret-auth.ts` (thiếu/ngắn < 32 → 503; sai → 401; so sha256 + `timingSafeEqual`; POS không ký HMAC — researcher-01 §4). Nhận dạng `products` theo hình dạng docs (`data.record.variations` là mảng; D4) → **luôn** gọi Deploy Hook `DEPLOY_HOOK_URL` (rỗng thì đọc `VERCEL_DEPLOY_HOOK_URL`) (Deploy Hook tự huỷ build trùng, trần 60/giờ/project; không chặn ở đầu khoảng nên không nuốt lần đổi giá sau). Hình khác → 204. Hook lỗi → 502 để POS gửi lại. Không log URL hook. <!-- Red Team: debounce -->
- `src/lib/rebuild/trigger.ts`: host cho phép (https, cổng mặc định, không user/password, không fragment) `https://api.vercel.com/v1/integrations/deploy/…`, Cloudflare `https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>` hoặc `https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/<id>`, hoặc loopback http; POST không thân, `redirect: 'manual'`, timeout 5 s, tối đa 2 lần (chỉ lỗi mạng/timeout/5xx); lỗi không mang URL (D5).
- `vercel.json` `crons` (D6, ngã rẽ 1): `0 20 * * *` (03:00 VN) → `/api/rebuild-cron` (Bearer `CRON_SECRET`) → Deploy Hook; `0 0 * * *` (07:00 VN) → `/api/freshness-cron` (quét độ tươi). Hợp lệ Hobby (1 lần/ngày mỗi mục). Pro: có thể đổi độ tươi thành `*/15` sau khi thêm khử lặp cảnh báo (ghi chú ở README).
- Build xuất `/build-info.json` `{ schemaVersion, builtAt, catalogSource, catalogFetchedAt, catalogHash, variationCount, models: [{slug, priceFrom}] }` (D10; 3 khoá thêm so Q21, ngã rẽ 5) và `/catalog-public.json` = `serializeSnapshot(buildSnapshot(catalog đã qua chốt chặn))` (đúng format snapshot phase 03; D9).
- Baseline ngưỡng mềm (D11): chỉ khi nguồn live **và** `VERCEL_ENV=production`, đọc `https://www.noithatminhphuc.com/build-info.json` (chỗ nối test `BUILD_INFO_URL`, chỉ URL đó hoặc loopback), timeout 5 s, ≤ 256 KB; không hợp lệ/không đọc được → snapshot commit + dòng log mã lý do; mốc = `{...snapshot, ...live}`, `variationCount` live.
- Cảnh báo (D7, D8): `/api/freshness-cron` đọc `build-info.json` live; `catalogFetchedAt` cũ > 26 giờ, hoặc không đọc được → 1 tin Telegram "build catalog không lên live — kiểm log Vercel" (bắt build FAIL do chốt chặn). Thiếu env Telegram → 503. <!-- Red Team: silent FAIL -->
- Cập nhật mốc snapshot (D12, D13): GitHub Actions tuần `.github/workflows/catalog-snapshot.yml` chạy `scripts/catalog-snapshot-from-live.mjs` tải `/catalog-public.json` + `/build-info.json` từ live (**không cần key**, đối chiếu hash, lớp cứng, tuần tự hoá lại), khác `variations`/`currency` thì mở PR nhánh `chore/catalog-snapshot`; không tự merge (Astra 3). PR ghi rõ test hằng số 01/12 sẽ đỏ (ngã rẽ 8). <!-- Red Team: key in CI -->
- Đo (D14, D15): `scripts/measure-price-to-live.mjs --url <trang> --expect-price <giá> --t0 <ISO|now>` poll (mặc định 15 s) tới khi `data-price-from` ngoài `<a>` = giá mới → in phút + dòng JSON. Chạy ≥ 3 mẫu + 1 lần build FAIL (bản cũ còn live). Mục tiêu webhook ≤ 5 phút, cron ≤ 24 h — chưa đo.
- Thứ tự deploy (Q15): merge đợt cutover và đợt này liền nhau; đo ngay trên live; không đạt → Vercel Instant Rollback (Hobby chỉ lùi 1 bước — cần A1 trước khi đo).

## Files
Create: `src/pages/api/{pos-webhook,rebuild-cron,freshness-cron}.ts`, `src/pages/build-info.json.ts`, `src/pages/catalog-public.json.ts` (prerender), `src/lib/http/secret-auth.ts`, `src/lib/rebuild/trigger.ts`, `src/lib/rebuild/freshness.ts`, `src/lib/notify/telegram-alert.ts` (dùng lại ở phase 08), `src/lib/catalog/{build-info,live-baseline}.ts`, `.github/workflows/catalog-snapshot.yml`, `scripts/{measure-price-to-live,catalog-snapshot-from-live}.mjs`, `tests/rebuild-*.test.mjs`, `tests/test-inventory.test.mjs`, `tests/dist/dist-rebuild.test.mjs`, fixture webhook. Modify: `.gitignore`, `vercel.json` (`crons`), `src/lib/catalog/{source,build-catalog,errors}.ts`, `tests/build/catalog-build-fail.test.mjs` (1 dòng env + 3 ca), `tests/dist/dist-catalog.test.mjs` (1 dòng), `.cursor/skills/verify-noithatminhphuc/{bin/verify.mjs,SKILL.md,features/README.md}` (D19), README, `.env.example`, `docs/deployment-guide.md`.

## Tests Before
Theo D3–D14 (bảng trong đề): secret-auth 7 dòng; webhook 15 ca; trigger host/gọi lại/không lộ URL; cron 7 ca; độ tươi biên 26 giờ ± 1 ms; Telegram không lộ token; mốc live 7 dòng; script snapshot-from-live 10 ca; script đo 8 ca. Log đỏ trước ở `…/ban-gon/dot-3-red/`.

## Tests After
`pnpm test`, `pnpm run check`, `env -u PANCAKE_POS_SHOP_API_KEY pnpm build`, `pnpm test:build` (≥ 9), `pnpm test:dist` (≥ 24 + mới), prove 0 + cổng H1–H6 (D21). Đo thật chỉ sau A1, A2, A7, A8, A9, A11 + mẫu đổi giá thử anh chọn.

## Risk
- Shop có thể chỉ một `webhook_url` → bật có thể đè tích hợp đang dùng (kiểm trước, A8).
- Chưa rõ webhook bắn khi chỉ đổi giá, payload `products` mới dựng theo docs → dòng log `ignored` (chỉ tên khoá) lộ ra ở mẫu đo đầu; nếu không bắn, cron Pro so `catalogHash` là việc mới.
- Giá đổi thật > 30% → build FAIL đúng thiết kế; lối thoát `CATALOG_SOURCE=snapshot` theo runbook README (mốc live đóng lối "sửa snapshot bằng PR").
- PR snapshot tuần làm đỏ test hằng số 01/12 tới khi người duyệt sửa hằng số.
