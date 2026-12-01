---
phase: 9
title: "/api/lead, form, cảm ơn, Zalo, nguồn lead"
status: pending
priority: P1
effort: "chưa ước"
dependencies: [8]
---

# Phase 09: Endpoint lead, form "Liên hệ đặt hàng", trang cảm ơn, Zalo, nguồn lead; bỏ Formspree

## Goal
Mỗi sản phẩm có nút "Liên hệ đặt hàng" mở form ngắn (tên, SĐT, ghi chú, sản phẩm điền sẵn) → `POST /api/lead` → mã tiếp nhận → trang cảm ơn có câu "muốn trao đổi ngay thì bấm Zalo"; nút Zalo 0799169486 luôn hiện; nguồn lead (UTM/landing/slug bài) đi vào lead, Telegram, note POS.

## Thiết kế
- `src/pages/api/lead.ts` (`prerender = false`): nhận form-urlencoded (không JS → 303 `/cam-on?ma=<code>`) và JSON (JS → `{receipt}`); validate: tên 1–80, SĐT VN chuẩn hoá hợp lệ, ghi chú ≤ 1000, `product_slug` ∈ map hoặc rỗng, `submission_id` uuid, honeypot rỗng, `consent` = on (Astra 4); rate limit theo `HMAC(LEAD_IP_SALT, ip)` 5/10 phút (bảng); INSERT → trả ngay → `waitUntil(deliver(id))` (`@vercel/functions` thêm **trực tiếp, ghim phiên bản** vào `dependencies` — lock hiện chỉ có transitive 2.2.13; xác minh trên adapter 9.0.2 đang khoá; no-op ngoài Vercel thì worker giao). Kho lỗi → 503, form hiện "chưa gửi được, bấm Zalo/gọi 0799169486" — **không** trả OK. <!-- Red Team: @vercel/functions -->
- `src/pages/api/lead-worker.ts` (cron, `Authorization: Bearer <CRON_SECRET>`): `CRON_SECRET` thiếu hoặc < 32 ký tự → 503 (không bao giờ so với `"undefined"`/rỗng); so sánh `timingSafeEqual(sha256(a), sha256(b))` (không lệch độ dài → không 500). Quét `deliveries` tồn, giao, đối soát ngày gửi digest Telegram "N lead, 0 tồn"; tồn > 15 phút → cảnh báo. <!-- Red Team: secret empty -->
- `src/pages/api/event.ts`: `sendBeacon` ghi `contact_events` (`zalo_click`, `call_click`) — báo riêng với lead (Astra 5).
- Form: component `LeadForm.astro` dùng ở `/lien-he` (sản phẩm điền sẵn từ `?san-pham=<slug>`, client đọc map công khai nhúng tĩnh) và `<dialog>` trên trang sản phẩm; `submission_id` sinh khi mở form; nguồn first-touch (utm_*, landing path, referrer, `blog_slug`) lưu `sessionStorage`, gửi kèm.
- Zalo: nút Zalo 0799169486 **luôn hiện** — đặt ở `BaseLayout.astro` (nút nổi mọi trang) + trên trang sản phẩm/cảm ơn; `https://zalo.me/0799169486`; zalo.me không có tham số điền sẵn chính thức (researcher-02 §5) → bấm = `navigator.clipboard.writeText("Chào Minh Phúc, em cần báo giá <Tên mẫu> (mã <slug>)")` rồi mở chat; clipboard lỗi → hiện ô chữ chọn sẵn + nút "Chép"; mọi lần bấm ghi `contact_events`. Check `zalo-always-visible`: mọi trang crawl có link `zalo.me/0799169486`. <!-- Fable: Zalo always visible -->
- `/cam-on` tĩnh: mã tiếp nhận từ query, câu "Muốn trao đổi ngay thì bấm Zalo" + nút Zalo.
- Bỏ: `src/lib/lead-endpoint.ts` + test, env `FORMSPREE_ENDPOINT`, newsletter footer (Q7 mặc định bỏ: chỉ thu email, không tạo được khách POS).
- Thiếu env lead (DB) → form khoá + hotline/Zalo (giữ hành vi PR #2), không POST placeholder.

## Sổ check (đợt 5 — lead)
| Check cũ | Xử lý | Check mới |
|---|---|---|
| `contact-entry` | Giữ | — |
| `contact-action-configured` | Thay | form `action="/api/lead"` cùng origin, `method=POST` |
| `contact-invalid-empty` | Giữ | (tên, SĐT required) |
| `contact-invalid-email` | Thay | `contact-invalid-phone`: SĐT sai định dạng bị chặn, 0 lead |
| `contact-whitespace-only` | Thay (chặt hơn) | severity `bug` (cũ observation) |
| `contact-valid-submit` | Thay (chặt hơn) | mock Telegram nhận đúng 1 tin chứa tên/SĐT/ghi chú/slug/mã; `LEAD_POS_WRITE=on` trong harness → mock POS đúng 1 customer + 1 note có mã |
| `contact-post-submit-page` | Thay (chặt hơn) | `bug`: trình duyệt ở `/cam-on` hiện mã khớp DB + câu Zalo |
| `newsletter-invalid-empty`, `newsletter-valid-submit` | **Xoá có lý do** (Q7: newsletter dùng chung form Formspree bị bỏ; không có nơi nhận email, không tạo được khách POS) — 2 check `bug` đang pass ở baseline, dòng xoá thật duy nhất | thêm `forms-post-same-origin` (không phải thay tương đương): **fail** khi có `<form>` nào trên các trang crawl không post `/api/lead` |
| `no-real-lead-egress` | Thay (chặt hơn) | server-side: env base URL Telegram/POS trỏ mock, key canary; mock log có đủ request; tiến trình app không mở kết nối ngoài loopback tới host lead (`no-real-lead-egress-server`) + giữ phần trình duyệt |
| `contact-console` | Giữ | — |
| — | Thêm | `product-lead-dialog`: trang sản phẩm → "Liên hệ đặt hàng" → dialog có sản phẩm điền sẵn → gửi → `/cam-on` |
| — | Thêm | `zalo-click-logged`: bấm Zalo → `contact_events` +1, clipboard chứa tên + slug |
| — | Thêm | `lead-store-down`: DB tắt → không trang cảm ơn, có thông báo + Zalo |
| `catalog-product-contact-cta` (link "Liên hệ" → `/lien-he`) | Thay (chặt hơn) | trang sản phẩm có nút "Liên hệ đặt hàng" mở dialog với sản phẩm điền sẵn **và** link "Liên hệ" tới `/lien-he?san-pham=<slug>` vẫn 200 với sản phẩm điền sẵn |

Harness: mock server thêm route `/tg/bot<token>/sendMessage` và `/pos/shops/:id/customers…`; launch đặt `TELEGRAM_API_BASE`, `PANCAKE_POS_BASE_URL`, `LEAD_STORE=pglite:<run>/db`, `LEAD_POS_WRITE=on`, token/key canary.

## Đo p95 (mục tiêu < 5 s, "đo trên mock")
`node scripts/measure-lead-latency.mjs --base http://127.0.0.1:4377 --n 50 --mock-latency 600-1200` → in p50/p95 từ submit tới lúc mock POS có note; lưu `$E/lead-latency.json`. Trên preview Vercel: chỉ khi anh cho env preview + POS mock công khai/sandbox (A7); chưa làm = "chưa đo".

## Files
Create: `src/pages/api/{lead,lead-worker,event}.ts`, `src/lib/http/secret-auth.ts` (dùng chung với phase 10), `src/components/lead/{LeadForm,ZaloButton}.astro`, `src/pages/cam-on.astro`, `src/lib/lead/{validate,source}.ts`, `scripts/measure-lead-latency.mjs`, `tests/lead-api.test.mjs`, `tests/lead-validate.test.mjs`, `tests/secret-auth.test.mjs` (env trống + `Bearer undefined` → 503/401; header rỗng → 401; sai độ dài → 401 không 500), `.cursor/skills/verify-noithatminhphuc/lib/egress-guard.mjs` (hook `--import` bọc `fetch`/`net.connect`/`tls.connect` trong tiến trình app dưới harness: host không loopback → ghi log + ném lỗi; check `no-real-lead-egress-server` đọc log này). Modify: `lien-he.astro` (prerender tĩnh: form post `/api/lead`), trang sản phẩm, `Footer.astro`, `vercel.json` (cron `*/5 * * * *` nếu Pro; region `sin1`; CSP giữ bản chốt ở phase 04), `package.json` (`@vercel/functions`), harness theo sổ (launch truyền env **khai báo tường minh**, không kế thừa biến Telegram/POS/DB thật của shell). Lighthouse SEO cho `/lien-he/`, `/cam-on/` theo lệnh phase 05. <!-- Red Team: egress, env inheritance -->
Delete: `src/lib/lead-endpoint.ts`, `tests/lead-endpoint.test.mjs`.

## Tests Before
`lead-validate` (SĐT VN: `0799169486`, `+84799169486`, `84 799 169 486` hợp lệ; `12345`, chữ → lỗi); `lead-api` (urlencoded → 303 `/cam-on?ma=`; JSON → 200 `{receipt}`; kho lỗi → 503; honeypot → 200 giả, không INSERT; thiếu consent → 400; rate limit thứ 6 → 429; nguồn UTM lưu vào `source`, xuất hiện trong text Telegram và note POS); các check harness mới đỏ trước khi code.

## Tests After
`pnpm test` 0; `pnpm run check` 0; build 0; prove 0 + cổng verify; `measure-lead-latency` p95 < 5000 ms (mock).

## Risk
- `waitUntil` trong endpoint Astro/Vercel chưa xác minh → nếu không chạy, worker cron giao (trễ ≤ 5 phút trên Pro; ≤ 24 h trên Hobby — lý do cần Pro, A1).
- Spam vào POS không gỡ được → honeypot + rate limit + cầu dao.
