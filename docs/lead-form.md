# Form lead "Liên hệ đặt hàng"

Trạng thái: đã có endpoint `/api/lead`, component form, trang `/cam-on`. **Chưa gắn vào trang nào**
(chờ PR #3/#5/#7 merge, xem "Việc nối sau"). Thiết kế gốc: `plans/261130-2307-ban-gon-pancake-pos/phase-08`, `phase-09`, `defaults-and-approvals.md` (nhánh `ph/bg-02-catalog-cutover`).

## Luồng

```mermaid
flowchart LR
  F[LeadForm] -->|POST JSON / form| G{Origin lạ hoặc Sec-Fetch-Site: cross-site?}
  G -->|có| E403[403]
  G -->|không| B{body ≤ 16 KB trong 5 s, JSON/urlencoded?}
  B -->|quá cỡ| E413["413 (form: 303 /lien-he?loi=1)"]
  B -->|quá giờ| E408["408 (form: 303 /lien-he?loi=1)"]
  B -->|sai loại| E415[415]
  B --> H{honeypot?}
  H -->|có| OK0[OK giả, không gửi gì]
  H -->|không| V[validate] -->|sai| E400[400 + lỗi từng trường]
  V --> R[rate limit] -->|quá| E429[429, không ghi gì vào store]
  R --> S{submission_id đã giao / đang xử lý?}
  S -->|đã giao| OK1[mã cũ]
  S -->|đang xử lý| E409[409]
  S -->|chưa| C[mã MP-XXXXXX + cầu dao nếu LEAD_POS_WRITE=on]
  C --> P[POS: tìm SĐT → giữ chỗ 1-2 lần ghi → tạo nếu chưa có → create_note]
  P --> T[Telegram: luôn gửi, kèm cờ POS]
  T --> D{Telegram hoặc POS nhận?}
  D -->|có| OK["200 {receipt} / 303 /cam-on?ma="]
  D -->|không| E503[503 + Zalo/hotline]
```

- Code: `src/lib/lead/{validate,store,breaker,pos-lead-client,telegram-lead,message,handler}.ts`, `src/pages/api/lead.ts`, `src/components/lead/{LeadForm,ZaloButton}.astro`, `src/pages/cam-on.astro`.
- Cờ POS trong tin Telegram: `đã tạo khách <id> + ghi chú` | `đã ghi chú khách <id>` | `LỖI <mã>` | `LỖI <mã> (đã tạo khách <id>)` / `LỖI <mã> (khách <id>)` khi chỉ bước ghi chú lỗi | `tắt` | `tạm khoá (cầu dao)`.
- Tin Telegram (`message.ts`): dòng mã, `POS:` và cảnh báo cầu dao đứng đầu, không bao giờ bị cắt; rồi tên, SĐT, sản phẩm, khối ghi chú, trang. Tổng ≤ 4000 ký tự UTF-16 (Telegram giới hạn 4096): phần khách nhập bị cắt sau khi defang, theo code point, gắn `…`. Sản phẩm chỉ có slug (từ `?san-pham=`) hiện một lần, không `slug (slug)`.
- Ghi chú POS: `Lead từ web, chưa xác minh — mã <MP-…>` + sản phẩm, khối ghi chú, trang.
- Form không JS: 303 `/cam-on?ma=<mã>`; mọi lỗi (400, 408, 413, 429, 503…) → 303 `/lien-he?loi=1`, kể cả body urlencoded quá 16 KB (không trả 413 cho form). `/cam-on` khi tắt JS có câu `<noscript>` chỉ mã nằm sau `?ma=` trên thanh địa chỉ.
- Cầu dao (dính, chỉ khi `LEAD_POS_WRITE=on`): > 30 lead/giờ hoặc > 100 lần ghi POS/24 giờ → ngừng ghi POS, Telegram vẫn nhận kèm cảnh báo. POS tắt thì cầu dao không đếm lead, không cảnh báo, nên bật POS lên không bị kẹt mở sẵn. Mở lại: đổi giá trị `LEAD_POS_BREAKER_RESET` (vd ngày hôm nay) rồi deploy lại Worker. Đếm theo lần ghi thật: khách mới = 2 (tạo khách + note), khách cũ = 1; giữ chỗ nguyên tử sau bước tìm khách, trước lần ghi đầu, đóng dấu bằng giờ lúc giữ chỗ; mọi lần ghi trong 24 giờ đều tính kể cả của request đọc giờ muộn hơn, nên request hoàn tất lệch thứ tự không vượt được 100.
- Log chỉ có mã tiếp nhận + mã lỗi ngắn; không tên, SĐT, key, token. Store trong RAM chỉ giữ mã, submission_id, trạng thái giao, không giữ tên/SĐT/ghi chú; quá 500 bản ghi thì bỏ bản ghi chưa giao cũ nhất trước, bản ghi đã giao chỉ bị bỏ khi mọi bản ghi đều đã giao.

## Chống lạm dụng và chèn nội dung

- **IP**: chỉ lấy từ adapter nền tảng (`context.clientAddress` của Astro), handler nhận qua tham số `clientIp`. Không đọc `cf-connecting-ip`, `x-forwarded-for`, `x-real-ip` (client tự đặt được). Rate limit 5 lần/10 phút/IP (khoá HMAC). Không có IP → mọi request đó chung một bucket `unknown` 20 lần/10 phút.
- **Body**: đọc stream, đếm byte, quá 16 KB (16384 byte) thì huỷ stream và trả 413, kể cả khi không có `content-length`; đọc cả body quá 5 s thì huỷ stream, trả 408. Chỉ nhận `application/json` và `application/x-www-form-urlencoded` (bỏ qua charset, không phân biệt hoa thường); multipart, loại khác, thiếu Content-Type → 415.
- **Gửi chéo trang**: có `Origin` mà không phải origin của chính request, `https://noithatminhphuc.vn` hay `https://www.noithatminhphuc.vn` → 403; `Sec-Fetch-Site: cross-site` → 403. Thiếu cả hai (curl, trình duyệt cũ) vẫn qua.
- **Ký tự điều khiển**: trường một dòng (`name`, `phone`, `product`, `product_name`, `submission_id`) có ký tự Cc (`\r \n \t` NUL…), Cf (bidi, zero-width, BOM…), U+2028/2029, U+034F → 400 lỗi theo trường. `note` giữ xuống dòng (`\r\n` → `\n`), bỏ ký tự điều khiển/định dạng khác, tối đa 1000. Dấu kết hợp khác (Mn) vẫn nhận vì tiếng Việt dạng tổ hợp cần; chưa có ví dụ Mn nào giả được dòng.
- **Khối ghi chú**: trong Telegram và ghi chú POS, note nằm dưới dòng `Ghi chú:`, mỗi dòng có tiền tố `> `, nên không giả được dòng hệ thống `POS:`/`Mã:`. Telegram plain text, tắt link preview, `http(s)://` trong tên/sản phẩm/note/trang đổi thành `hxxp(s)://`; POS giữ URL gốc trong khối `> `.
- **page_url**: `new URL(value, https://noithatminhphuc.vn)`, chỉ http/https, chỉ path tương đối hoặc cùng origin (site, www, origin request), chỉ giữ pathname (bỏ query/hash); pathname sau percent-encode dài hơn 200, có `:` hoặc `//`, origin lạ, có khoảng trắng/ký tự điều khiển → bỏ (không lỗi). Form gửi `location.pathname`.
- **submission_id**: rate limit chạy trước, request bị 429 không ghi gì vào store; qua rate limit mới giữ chỗ nguyên tử (kiểm + lưu một bước): hai request song song cùng mã chỉ giao một lần. Gửi lại lead đã giao cũng tính một lượt rate limit.
- **Honeypot**: field `contact_hp_field` (nhãn "Để trống ô này", `autocomplete=off`, ẩn); trước là `website`, dễ bị trình duyệt tự điền.
- **SĐT**: form không có `pattern` phía client; server (`normalizeVnPhone`) quyết định, lỗi theo trường hiện trên form (có JS).

## Giới hạn hiện tại

- `LEAD_STORE` chỉ hỗ trợ trống/`memory`: lưu trong RAM **từng isolate** Cloudflare Worker, mất khi isolate bị thu hồi/deploy lại, rate limit và cầu dao tính riêng từng isolate (và từng vị trí edge). Giá trị khác → 503 `lead-store-unsupported`. Kho bền (adapter D1/KV) mới để TODO trong `store.ts`, chưa có binding.
- Không retry/outbox: POS lỗi thì chỉ báo `LỖI <mã>` trong Telegram, anh nhập tay.
- Thiếu `LEAD_IP_SALT` → vẫn rate limit, khoá HMAC-SHA256 (Web Crypto) bằng salt ngẫu nhiên sinh lần đầu dùng trong isolate (không đảo ngược được, không lưu IP thô).
- Rate limit, cầu dao, giữ chỗ submission_id chỉ đúng trong một isolate (store bộ nhớ). Đã biết, chờ adapter D1/KV.
- Logic `src/lib/lead/**` chỉ dùng Web API chuẩn (Request/Response, fetch, URL, `crypto.subtle`, `crypto.getRandomValues`/`randomUUID`, TextEncoder), không `node:*`, không đọc env toàn cục: handler nhận `env` qua tham số.
- `src/pages/api/lead.ts` là adapter mỏng: env lấy từ `locals.runtime.env` (Cloudflare) nếu có, không thì `process.env` (có guard `typeof process`); không dùng `import.meta.env` (Vite nhúng giá trị vào bundle lúc build). IP: chỉ `context.clientAddress`, không đọc header IP; không có thì `null`. Chạy `astro dev` cục bộ thì export env trong shell; file `.env` không được nạp vào `process.env`.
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
| `TELEGRAM_API_BASE` | không | chỉ cho mock: mặc định `https://api.telegram.org`, chỉ nhận đúng giá trị đó hoặc http loopback. Đã biết: lệch tên với `TELEGRAM_API_BASE_URL` của #7, chốt khi rebase |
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
