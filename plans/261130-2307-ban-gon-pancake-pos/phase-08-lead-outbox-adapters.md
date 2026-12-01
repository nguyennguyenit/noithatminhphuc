---
phase: 8
title: "Lead outbox bền: kho, Telegram, POS adapter"
status: pending
priority: P1
effort: "chưa ước"
dependencies: [4]
---

# Phase 08: Outbox lead bền + adapter Telegram, POS (Astra 1)

## Goal
Lead không bao giờ mất: lưu bền + mã tiếp nhận **trước** khi trả OK; giao Telegram và POS **độc lập** (thứ tự ưu tiên, không phụ thuộc), retry có lease, POS đúng 1 customer + 1 note mỗi lead dù timeout/retry.

## Quyết định (mặc định; anh gật kho A5)
- Kho: **Postgres Neon** qua Vercel Marketplace, vùng Singapore; function ghim `sin1` (Fable §1). Lý do: unique constraint + claim nguyên tử + truy vấn đối soát. Upstash Redis là phương án 2.
- Driver prod `@neondatabase/serverless` (HTTP, chỉ batch không tương tác) → **mọi claim/lease là một câu lệnh nguyên tử** (`UPDATE … WHERE … RETURNING`, `INSERT … ON CONFLICT … RETURNING`), không `BEGIN … FOR UPDATE`. Test logic: PGlite (một connection, **không** chứng minh race). Test race (1, 5, 10): Postgres thật nhiều connection qua `embedded-postgres` (devDep, binary cục bộ, không mạng) — bắt buộc chạy, không skip. Thêm 1 test hợp đồng qua driver Neon trên Neon branch khi anh gật A5 (trước đó ghi "chưa chạy"). <!-- Red Team: PGlite races -->
- Ghi POS sau cờ `LEAD_POS_WRITE` (mặc định `off`): lead ở trạng thái `pos=held`, chỉ gọi là **kênh nhận tạm** (Telegram + kho), không tuyên bố "đã vào POS" (Astra 1). Bật cờ chỉ sau cổng ghi thử (A6).
- Telegram: gửi văn bản thuần (không parse_mode), có mã tiếp nhận; at-least-once (không có idempotency phía Telegram) — đánh dấu `tg_message_id` ngay khi có.
- POS (researcher-01 §2–3, chưa xác minh hành vi thật): chuẩn hoá SĐT (`+84`/`84`→`0`, bỏ khoảng trắng/dấu) → `GET customers?search=<sđt>` → khớp chính xác `phone_numbers[]` → chưa có mới `POST customers {name, phoneNumber}` (không `createType: force`) → lưu `pos_customer_id` ngay → `POST customers/{id}/create_note {message}` có mã tiếp nhận; kết quả "không rõ" (timeout/5xx sau khi gửi) → lần sau đọc lại (search / `load_customer_notes` tìm mã) trước khi ghi.
- Khoá theo SĐT: bảng `pos_customers(phone PK, pos_customer_id, claimed_until, lease_token)` claim nguyên tử; mọi cập nhật kèm `WHERE lease_token = $tok`.
- Giao theo **từng kênh**: bảng `deliveries(lead_id, channel ∈ {telegram,pos}, state, attempts, next_at, claimed_until, lease_token, last_error_code)` — backoff POS không đẩy lùi Telegram; lease ≥ (số lệnh × timeout mỗi lệnh) + dư, timeout mỗi lệnh < lease; kết quả "không rõ" → chờ ≥ 2 phút rồi mới search lại (search POS có thể trễ). <!-- Red Team: per-channel lease -->
- Cầu dao **dính**: > 30 lead/giờ (Q9) hoặc > 100 lead ghi POS/ngày → POS `held`, Telegram cảnh báo, chỉ mở lại bằng tay (`LEAD_POS_BREAKER_RESET`); 4xx từ POS → `needs_human`, cảnh báo; 429 → backoff theo `retry_after`/mũ có trần. Note POS ghi rõ "Lead từ web, chưa xác minh — mã <code>". <!-- Red Team: spam -->
- PII: xoá `name/phone/note` sau 90 ngày **kể từ `created_at`** bất kể trạng thái (Q10); `last_error_code` chỉ lưu mã, không body lỗi; IP chỉ lưu HMAC với `LEAD_IP_SALT` (secret). <!-- Red Team: PII -->

## Schema (`db/migrations/001_leads.sql`)
`leads(id uuid pk, receipt_code text unique, submission_id uuid unique, soft_key text, created_at, name, phone, note, product_slug, source jsonb, consent_at, ip_hmac, tg_message_id, pos_customer_id, pos_note_done bool)`; `deliveries(...)` như trên; index `(soft_key, created_at)`; `pos_customers(...)`; `breaker(state, opened_at)`; `contact_events(id, type, product_slug, page, source jsonb, created_at)` (bấm Zalo/gọi, báo riêng — Astra 5).

## Files
Create: `db/migrations/001_leads.sql`, `src/lib/lead/{store.ts,receipt-code.ts,phone.ts,telegram.ts,pos-crm.ts,deliver.ts,breaker.ts}`, `tests/helpers/mock-telegram.mjs`, `tests/helpers/mock-pos-crm.mjs` (kiểm request theo trích đoạn OpenAPI ghim nguyên văn trong `tests/fixtures/pos/openapi-customer-excerpt.json`; chế độ "search trễ N giây" để test 4 không xanh nhờ mock nhất quán), `tests/lead-*.test.mjs`. Modify: `package.json` (deps `@neondatabase/serverless`; devDeps `@electric-sql/pglite`, `embedded-postgres`).

## Tests Before (đỏ trước; Fable §1 "test bắt buộc")
1. Hai insert cùng `submission_id` song song → 1 dòng, cùng `receipt_code`.
2. Cùng `soft_key` (hash SĐT chuẩn hoá + slug + ghi chú) trong 10 phút → trả lại mã cũ.
3. Telegram OK + POS 503 → `tg=sent`, `pos=retry`; POS hồi → worker giao → mock POS có **đúng 1** customer + **1** note chứa mã.
4. POS tạo customer rồi timeout (mock ghi nhận nhưng treo) → retry → search thấy → **không** tạo khách thứ 2; tương tự `create_note` timeout → đọc `load_customer_notes` thấy mã → không ghi note thứ 2.
5. Hai lead khác nhau cùng SĐT, giao song song → 1 customer, 2 note.
6. SĐT đã có trên POS dạng `+84 799 169 486` → khớp `0799169486`, không tạo mới.
7. "Function chết sau INSERT" (không gọi deliver) → worker quét `next_attempt_at` → giao đủ.
8. 429 → backoff, `next_attempt_at` tăng; 400 → `needs_human`, không retry, có cảnh báo.
9. `LEAD_POS_WRITE=off` → `pos=held`, mock POS 0 request; bật → xả đúng một lần mỗi lead.
10. Lease: hai worker cùng lúc → mỗi lead chỉ một worker giao.
11. Key canary (`PANCAKE_POS_SHOP_API_KEY=KEY-CANARY-123`, `TELEGRAM_BOT_TOKEN=TG-CANARY`) không xuất hiện trong log, `last_error`, response.
12. Đối soát: `reconcile()` phát hiện lead có `pos_state=done` mà mock không có note chứa mã → báo lệch.
13. Cầu dao: 31 lead/giờ → lead thứ 31 `pos=held`, Telegram nhận cảnh báo; sau 1 giờ vẫn `held` (dính) tới khi reset tay.
14. Telegram 429 kéo dài không làm trễ kênh POS và ngược lại (deliveries độc lập).
15. Worker A quá lease, worker B lấy lại; A trả kết quả muộn → cập nhật bị từ chối (lease_token khác), không ghi đè.

## Tests After
`pnpm test` 0; `pnpm run check` 0.

## Risk
- Hành vi POS thật (search theo SĐT, `createType`, id trong path, `create_note` cần `conversation_id`?) chưa xác minh → cờ tắt + cổng ghi thử A6 kiểm 6 điểm (Fable §2). Bản ghi test không xoá được qua API → anh xoá tay.
- Neon cold start (chưa đo) ảnh hưởng p95.
