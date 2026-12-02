# Form lead "Liên hệ đặt hàng"

Trạng thái: đã có endpoint `/api/lead`, component form, trang `/cam-on`. **Chưa gắn vào trang nào**
(chờ PR #3/#5/#7 merge, xem "Việc nối sau"). Thiết kế gốc: `plans/261130-2307-ban-gon-pancake-pos/phase-08`, `phase-09`, `defaults-and-approvals.md` (nhánh `ph/bg-02-catalog-cutover`).

## Luồng

```mermaid
flowchart LR
  F[LeadForm] -->|POST JSON / form| A["/api/lead"]
  A --> H{honeypot?}
  H -->|có| OK0[OK giả, không gửi gì]
  H -->|không| V[validate] -->|sai| E400[400 + lỗi từng trường]
  V --> R[rate limit 5/10 phút/IP] -->|quá| E429[429]
  R --> C[mã MP-XXXXXX + cầu dao]
  C --> P[POS: tìm SĐT → tạo nếu chưa có → create_note]
  P --> T[Telegram: luôn gửi, kèm cờ POS]
  T --> D{Telegram hoặc POS nhận?}
  D -->|có| OK["200 {receipt} / 303 /cam-on?ma="]
  D -->|không| E503[503 + Zalo/hotline]
```

- Code: `src/lib/lead/{validate,store,breaker,pos-lead-client,telegram-lead,handler}.ts`, `src/pages/api/lead.ts`, `src/components/lead/{LeadForm,ZaloButton}.astro`, `src/pages/cam-on.astro`.
- Cờ POS trong tin Telegram: `đã tạo khách <id> + ghi chú` | `đã ghi chú khách <id>` | `LỖI <mã>` | `tắt` | `tạm khoá (cầu dao)`.
- Ghi chú POS: `Lead từ web, chưa xác minh — mã <MP-…>` + sản phẩm, ghi chú, trang.
- Form không JS: 303 `/cam-on?ma=<mã>`; lỗi → 303 `/lien-he?loi=1`.
- Cầu dao (dính): > 30 lead/giờ hoặc > 100 lần ghi POS/24 giờ → ngừng ghi POS, Telegram vẫn nhận kèm cảnh báo. Mở lại: đổi giá trị `LEAD_POS_BREAKER_RESET` (vd ngày hôm nay) rồi deploy lại Worker.
- Log chỉ có mã tiếp nhận + mã lỗi ngắn; không tên, SĐT, key, token.

## Giới hạn hiện tại

- `LEAD_STORE` chỉ hỗ trợ trống/`memory`: lưu trong RAM **từng isolate** Cloudflare Worker, mất khi isolate bị thu hồi/deploy lại, rate limit và cầu dao tính riêng từng isolate (và từng vị trí edge). Giá trị khác → 503 `lead-store-unsupported`. Kho bền (adapter D1/KV) mới để TODO trong `store.ts`, chưa có binding.
- Không retry/outbox: POS lỗi thì chỉ báo `LỖI <mã>` trong Telegram, anh nhập tay.
- Thiếu `LEAD_IP_SALT` → vẫn rate limit, khoá HMAC-SHA256 (Web Crypto) bằng salt ngẫu nhiên sinh lần đầu dùng trong isolate (không đảo ngược được, không lưu IP thô).
- Logic `src/lib/lead/**` chỉ dùng Web API chuẩn (Request/Response, fetch, URL, `crypto.subtle`, `crypto.getRandomValues`/`randomUUID`, TextEncoder), không `node:*`, không đọc env toàn cục: handler nhận `env` qua tham số.
- `src/pages/api/lead.ts` là adapter mỏng: env lấy từ `locals.runtime.env` (Cloudflare) nếu có, không thì `process.env` (có guard `typeof process`); không dùng `import.meta.env` (Vite nhúng giá trị vào bundle lúc build). IP: `cf-connecting-ip` → `x-forwarded-for` → `x-real-ip` → địa chỉ socket. Chạy `astro dev` cục bộ thì export env trong shell; file `.env` không được nạp vào `process.env`.
- Nhánh này vẫn build bằng `@astrojs/vercel` (chưa đổi `astro.config.mjs`/`package.json`); chuyển sang `@astrojs/cloudflare` là việc riêng.
- Mỗi request POS timeout 4 s, Telegram 5 s; tối đa 3 request POS + 1 Telegram nối tiếp.
- `/cam-on` hiện nằm trong sitemap (filter sitemap ở `astro.config.mjs`, file đang khoá).

## Env cần anh thêm (Cloudflare Worker: Variables/Secrets, không ghi giá trị ở đây)

Key và token đặt dạng Secret (`wrangler secret put` hoặc dashboard), đọc qua runtime env của Worker.

| Tên | Bắt buộc | Ghi chú |
|---|---|---|
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | có | thiếu cả hai mà POS không ghi được → form trả 503 + Zalo/hotline |
| `LEAD_IP_SALT` | nên có | chuỗi ngẫu nhiên dài |
| `LEAD_POS_WRITE` | không | chỉ đúng `on` mới ghi POS; mặc định tắt. Bật sau cổng ghi thử A6 |
| `PANCAKE_POS_SHOP_API_KEY` | khi `LEAD_POS_WRITE=on` | chỉ env Production |
| `PANCAKE_POS_SHOP_ID` | không | trống → `407195186` |
| `PANCAKE_POS_BASE_URL` | không | chỉ `https://pos.pages.fm/api/v1` hoặc http loopback (mock) |
| `TELEGRAM_API_BASE` | không | chỉ cho mock: mặc định `https://api.telegram.org`, chỉ nhận đúng giá trị đó hoặc http loopback |
| `LEAD_STORE` | không | trống/`memory` |
| `LEAD_POS_BREAKER_RESET` | không | đổi giá trị để mở lại cầu dao |

## Nguồn tài liệu POS

- https://pos.pancake.vn/developers/api/en/customer.md (tìm/tạo khách, `create_note`)
- https://pos.pancake.vn/developers/api/en/authentication.md (`api_key` qua query)
- https://pos.pancake.vn/developers/api/en/errors.md (429 code 106/109, không idempotency, không sandbox)

## Chưa xác minh trên shop thật (cổng ghi thử A6)

1. `GET /customers?search=<SĐT>` có khớp theo SĐT không (code đã tự so khớp chính xác `phone_numbers[]`, nhưng nếu search không trả theo SĐT thì sẽ tạo khách trùng).
2. `{CUSTOMER_ID}` trong `create_note` là `id` hay `customer_id` (code dùng `id`).
3. `create_note` có cần `conversation_id`/`page_id` không.
4. Không gửi `createType` thì POS có tự chặn trùng SĐT không.
5. Cổng A6: ghi 1 khách test với `LEAD_POS_WRITE=on`, kiểm khách + note trên POS, anh xoá tay rồi mới bật thật.

## Việc nối sau khi PR #3/#5/#7 merge

1. `/lien-he`: thay form Formspree bằng `<LeadForm />` (đọc `?san-pham=<slug>`), bỏ `src/lib/lead-endpoint.ts` + `tests/lead-endpoint.test.mjs`, bỏ `FORMSPREE_ENDPOINT`.
2. Bỏ newsletter footer (Q7), thay check harness bằng `forms-post-same-origin`.
3. Trang sản phẩm: `<LeadForm product={{ slug, name }} />` (dialog "Liên hệ đặt hàng") và link `/lien-he?san-pham=<slug>`; map slug → tên lấy từ catalog (#5).
4. Thay `src/lib/lead/telegram-lead.ts` bằng `src/lib/notify` (#7). #7 đọc `TELEGRAM_API_BASE_URL`, ở đây `TELEGRAM_API_BASE` (theo phase 09): chốt một tên khi rebase.
5. Dùng chung `src/lib/catalog/pos-base-url.ts` + `errors.ts` (#3/#5) thay phần kiểm base URL trong `pos-lead-client.ts`.
6. Cập nhật harness verify theo sổ check phase 09 (mock `/tg/bot<token>/sendMessage`, `/pos/shops/:id/customers…`, `LEAD_POS_WRITE=on`, canary).
7. Thêm các env trên vào `.env.example` (chỉ tên).
8. Loại `/cam-on` khỏi sitemap trong `astro.config.mjs`.
