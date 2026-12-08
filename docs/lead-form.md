# Form lead "Liên hệ đặt hàng"

Trạng thái: đã có endpoint `/api/lead`, component form, trang `/cam-on`. **Chưa gắn vào trang nào**
(chờ PR #3/#5/#7 merge, xem "Việc nối sau"). Thiết kế gốc: `plans/261130-2307-ban-gon-pancake-pos/phase-08`, `phase-09`, `defaults-and-approvals.md` (nhánh `ph/bg-02-catalog-cutover`).

## Luồng

```mermaid
flowchart LR
  F[LeadForm] -->|POST JSON / form| A{"Astro checkOrigin: body form-like (urlencoded, multipart, text/plain) hoặc thiếu Content-Type, mà thiếu Origin hoặc Origin khác origin request?"}
  A -->|có| A403["403 Cross-site POST form submissions are forbidden (trước handler)"]
  A -->|không| G{Origin lạ hoặc Sec-Fetch-Site: cross-site?}
  G -->|có| E403[403]
  G -->|không| B{body ≤ 16 KB trong 5 s, JSON/urlencoded?}
  B -->|quá cỡ| E413["413 (form: 303 /lien-he?loi=1)"]
  B -->|quá giờ| E408["408 (form: 303 /lien-he?loi=1)"]
  B -->|sai loại| E415[415]
  B --> H{honeypot?}
  H -->|có| OK0[OK giả, không gửi gì]
  H -->|không| V[validate] -->|sai| E400[400 + lỗi từng trường]
  V --> R[rate limit] -->|quá| E429[429, không ghi gì vào store]
  R --> S{giữ chỗ submission_id}
  S -->|đã giao| OK1[mã cũ]
  S -->|đang xử lý| E409[409]
  S -->|có thể đã gửi / ghi dở| E503b[503, không gửi lại]
  S -->|store đầy| E503c["503 lead-store-full (form: 303 ?loi=store-full)"]
  S -->|giữ được| C[mã MP-XXXXXX + cầu dao nếu LEAD_POS_WRITE=on]
  C --> P[POS: tìm SĐT → giữ chỗ 1-2 lần ghi → tạo nếu chưa có → create_note]
  P --> T[Telegram: luôn gửi, kèm cờ POS]
  T --> D{Telegram hoặc POS nhận?}
  D -->|có| OK["200 {receipt} / 303 /cam-on?ma="]
  D -->|không| E503[503 + Zalo/hotline]
```

- Code: `src/lib/lead/{validate,store,breaker,pos-lead-client,telegram-lead,message,timeout,handler}.ts`, `src/pages/api/lead.ts`, `src/components/lead/{LeadForm,ZaloButton}.astro`, `src/pages/cam-on.astro`.
- Cờ POS trong tin Telegram: `đã tạo khách <id> + ghi chú` | `đã ghi chú khách <id>` | `LỖI <mã>` | `LỖI <mã> (đã tạo khách <id>)` / `LỖI <mã> (khách <id>)` khi chỉ bước ghi chú lỗi | `tắt` | `tạm khoá (cầu dao)`.
- Tin Telegram (`message.ts`): dòng mã, `POS:` và cảnh báo cầu dao đứng đầu, không bao giờ bị cắt; rồi tên, SĐT, sản phẩm, khối ghi chú, trang. Tổng ≤ 4000 ký tự UTF-16 (Telegram giới hạn 4096): phần khách nhập bị cắt sau khi defang, theo code point, gắn `…`. Sản phẩm chỉ có slug (từ `?san-pham=`) hiện một lần, không `slug (slug)`.
- Ghi chú POS: `Lead từ web, chưa xác minh — mã <MP-…>` + sản phẩm, khối ghi chú, trang.
- Form không JS: 303 `/cam-on?ma=<mã>`; mọi lỗi (400, 408, 413, 429, 503…) → 303 `/lien-he?loi=1`, store đầy → `/lien-he?loi=store-full`, kể cả body urlencoded quá 16 KB (không trả 413 cho form). `LeadForm` đọc `?loi=` để hiện lời nhắn + nút Zalo (JS) và luôn có đoạn `<noscript>` nhắc Zalo/0799169486; luồng JSON hiện `message` server trả về. `/cam-on` khi tắt JS có câu `<noscript>` chỉ mã nằm sau `?ma=` trên thanh địa chỉ.
- Cầu dao (dính, chỉ khi `LEAD_POS_WRITE=on`): > 30 lead/giờ hoặc > 100 lần ghi POS/24 giờ → ngừng ghi POS, Telegram vẫn nhận kèm cảnh báo. POS tắt thì cầu dao không đếm lead, không cảnh báo, nên bật POS lên không bị kẹt mở sẵn. Mở lại: đổi giá trị `LEAD_POS_BREAKER_RESET` (vd ngày hôm nay) rồi deploy lại Worker. Đếm theo lần ghi thật: khách mới = 2 (tạo khách + note), khách cũ = 1; giữ chỗ nguyên tử sau bước tìm khách, trước lần ghi đầu, đóng dấu bằng giờ lúc giữ chỗ; mọi lần ghi trong 24 giờ đều tính kể cả của request đọc giờ muộn hơn, nên request hoàn tất lệch thứ tự không vượt được 100.
- Log (`console` qua `log` của handler): chỉ mã tiếp nhận `MP-…` và mã ngắn (`telegram=sent|tg-…`, `pos=sent|off|breaker|pos-…`). Không mã khách POS, SĐT, tên, ghi chú, key, token: cờ POS có mã khách chỉ nằm trong tin Telegram gửi chủ shop. Test `tests/lead-log.test.mjs` kiểm mọi nhánh với giá trị canary. Store trong RAM chỉ giữ mã tiếp nhận, submission_id, trạng thái giao, mã khách POS; không giữ tên/SĐT/ghi chú.
- Mã khách POS chỉ nhận dạng `[A-Za-z0-9_-]{1,64}`; khác thì coi như không có mã (khách tìm thấy bị bỏ qua, khách vừa tạo → `pos-bad-response`).

## Chống gửi trùng (idempotency)

Bất biến: một `submission_id` không bao giờ làm Telegram hay POS nhận 2 lần.

- Store khoá theo `submission_id` (mã tiếp nhận chỉ để hiển thị). Rate limit chạy trước; request bị 429 hay lỗi trước bước giữ chỗ (400, 403, 408, 413, 415, honeypot) không ghi gì vào store.
- Giữ chỗ là một bước nguyên tử. Bản ghi sống trong cửa sổ `DEDUPE_TTL_MS` = 24 giờ kể từ lúc giữ chỗ; trong cửa sổ đó chỉ bản ghi chắc chắn chưa gửi (dưới đây) mới có thể bị dọn.
- Store tối đa 500 bản ghi. Đầy thì dọn đúng một bản ghi cho lần giữ chỗ mới, theo thứ tự:
  1. bản ghi chắc chắn chưa gửi: mọi kênh `failed`/`skipped` và không có mã khách POS, cũ nhất trước, kể cả trong 24 giờ. Bản ghi này không bảo vệ gì (gửi lại cùng mã vẫn được giữ chỗ lại), nên dọn nó không phá bất biến; nhờ vậy request bị Telegram từ chối (4xx) dồn đầy store không khoá form của khách thật;
  2. nếu không có: bản ghi đã xong (không `pending`) đã quá 24 giờ, cũ nhất trước;
  3. vẫn không có: request mới nhận 503 `lead-store-full` với lời nhắn Zalo/0799169486, không gửi Telegram/POS, không xoá bản ghi nào. Tình trạng này kéo dài tối đa 24 giờ (tới khi bản ghi cũ nhất quá TTL), xem "Giới hạn đã biết".

  Không bao giờ dọn trong 24 giờ: bản ghi `sent`, `unknown`, `pending`, và mọi bản ghi có mã khách POS (kể cả `failed`). Bản ghi `pending` không bị dọn kể cả quá 24 giờ. Bản ghi vừa giữ chỗ (`pending`) không bao giờ bị chính nó hay request song song loại.
- Gửi lại cùng mã: đã giao → mã cũ (200); đang xử lý → 409; mọi trường hợp khác có thể đã có gì đi ra → 503, không gửi lại. Chỉ cho giữ chỗ lại khi chắc chắn chưa có gì đi ra: mọi kênh `failed`/`skipped` và POS chưa có khách.
- Kênh `unknown`: request đã đi mà không biết kết quả (Telegram timeout, lỗi mạng, 5xx, không đọc được trả lời; POS lỗi sau khi đã giữ chỗ ghi). Kênh này chặn gửi lại như `sent`. Telegram 4xx, thiếu cấu hình, lỗi lúc tìm khách POS mới là "chắc chắn chưa gửi".
- Các đường có thể làm mất bản ghi chống trùng đã rà:
  - evict: bản ghi chắc chắn chưa gửi (mọi kênh `failed`/`skipped`, không mã khách POS) trước, rồi bản ghi quá TTL và không `pending`;
  - ghi đè khi giữ chỗ lại: chỉ khi chưa có gì đi ra;
  - 429 và lỗi trước giữ chỗ: không ghi gì;
  - lỗi ngoài dự kiến sau giữ chỗ: `try/catch` chốt bản ghi theo tiến độ thật (giữ ngoài store), kênh chưa thử → `failed`, đã gửi → `sent`, chưa rõ → `unknown`;
  - nếu chính bước chốt cũng lỗi, bản ghi kẹt `pending`: gửi lại nhận 409, không gửi trùng, bản ghi `pending` không bị dọn;
  - khởi động lại/redeploy isolate: store bộ nhớ mất hết (giới hạn đã biết, xem "Giới hạn đã biết").
- Gửi lại lead đã giao vẫn tốn một lượt rate limit (rate limit chạy trước giữ chỗ để flood 429 không ghi vào store). Chấp nhận.

## Chống lạm dụng và chèn nội dung

- **IP**: chỉ lấy từ adapter nền tảng (`context.clientAddress` của Astro), handler nhận qua tham số `clientIp`. Không đọc `cf-connecting-ip`, `x-forwarded-for`, `x-real-ip` (client tự đặt được). Rate limit 5 lần/10 phút/IP (khoá HMAC). Không có IP → mọi request đó chung một bucket `unknown` 20 lần/10 phút.
- **Body**: đọc stream, đếm byte, quá 16 KB (16384 byte) thì huỷ stream và trả 413, kể cả khi không có `content-length`; đọc cả body quá 5 s thì huỷ stream, trả 408. Chỉ nhận `application/json` và `application/x-www-form-urlencoded` (bỏ qua charset, không phân biệt hoa thường); multipart, loại khác, thiếu Content-Type → 415.
- **Gửi chéo trang**: hai lớp nối tiếp.
  - Lớp Astro (đứng trước handler): `security.checkOrigin` mặc định `true` khi output server, repo không tắt; middleware trong `astro/dist/core/app/middlewares.js`. Với `POST` form-like (`application/x-www-form-urlencoded`, `multipart/form-data`, `text/plain`), Astro so header `Origin` với đúng origin của request: **thiếu `Origin` hoặc Origin khác** → 403 `Cross-site POST form submissions are forbidden`, handler không chạy. Vậy form không JS và curl gửi urlencoded mà không có `Origin` bị 403, không qua. Thiếu Content-Type mà Origin không khớp cũng bị lớp này chặn 403 (trước 415 của handler). `POST application/json` (form có JS) không bị lớp này chặn khi thiếu Origin.
  - Lớp handler: có `Origin` mà không phải origin của chính request, `https://noithatminhphuc.vn` hay `https://www.noithatminhphuc.vn` → 403; `Sec-Fetch-Site: cross-site` → 403. Bản thân handler cho qua khi thiếu cả hai (unit test gọi `handleLead` trực tiếp kiểm hành vi này); khi chạy qua Astro, chỉ request JSON thiếu cả hai mới tới được đây và qua.
- **Ký tự điều khiển**: trường một dòng (`name`, `phone`, `product`, `product_name`, `submission_id`) có ký tự Cc (`\r \n \t` NUL…), Cf (bidi, zero-width, BOM…), U+2028/2029, U+034F → 400 lỗi theo trường. `note` giữ xuống dòng (`\r\n` → `\n`), bỏ ký tự điều khiển/định dạng khác, tối đa 1000. Dấu kết hợp khác (Mn) vẫn nhận vì tiếng Việt dạng tổ hợp cần; chưa có ví dụ Mn nào giả được dòng.
- **Khối ghi chú**: trong Telegram và ghi chú POS, note nằm dưới dòng `Ghi chú:`, mỗi dòng có tiền tố `> `, nên không giả được dòng hệ thống `POS:`/`Mã:`. Telegram plain text, tắt link preview, `http(s)://` trong tên/sản phẩm/note/trang đổi thành `hxxp(s)://`; POS giữ URL gốc trong khối `> `.
- **page_url**: `new URL(value, https://noithatminhphuc.vn)`, chỉ http/https, chỉ path tương đối hoặc cùng origin (site, www, origin request), chỉ giữ pathname (bỏ query/hash); pathname sau percent-encode dài hơn 200, có `:` hoặc `//`, origin lạ, có khoảng trắng/ký tự điều khiển → bỏ (không lỗi). Form gửi `location.pathname`.
- **submission_id**: xem mục "Chống gửi trùng".
- **Honeypot**: field `contact_hp_field` (nhãn "Để trống ô này", `autocomplete=off`, ẩn); trước là `website`, dễ bị trình duyệt tự điền.
- **SĐT**: form không có `pattern` phía client; server (`normalizeVnPhone`) quyết định, lỗi theo trường hiện trên form (có JS).

## Giới hạn đã biết (KNOWN LIMITATION): store bộ nhớ

Đây là **giới hạn đã biết (KNOWN LIMITATION)**, giữ nguyên cho tới khi có kho bền.

- Store in-memory tối đa 500 bản ghi, **theo từng isolate**. Store có thể bị đầy bởi các lead **đã gửi thành công** (Telegram đã nhận), kể cả lead của kẻ xấu gửi qua form.
- Khi đầy, lead chắc chắn chưa gửi (mọi kênh `failed`/`skipped`, không mã khách POS) vẫn được dọn như hiện tại. Lead đã giao (`sent`), `unknown`, `pending` hoặc có mã khách POS thì được giữ trong 24 giờ (`pending` giữ cả sau 24 giờ).
- Khi store đầy bởi các bản ghi được giữ đó, khách thật nhận 503 `lead-store-full` (kèm lời nhắn Zalo/gọi 0799169486) trong tối đa 24 giờ.
- Rate limit, cầu dao, chống gửi trùng cũng chỉ đúng trong một isolate, và mất khi isolate bị thu hồi/deploy lại.
- Kho bền (Cloudflare KV/D1) sẽ là **một PR riêng**, làm sau khi #12 (chuyển site sang Cloudflare) đã lên Cloudflare.

## Giới hạn hiện tại

- `LEAD_STORE` chỉ hỗ trợ trống/`memory`: lưu trong RAM **từng isolate** Cloudflare Worker, mất khi isolate bị thu hồi/deploy lại, rate limit và cầu dao tính riêng từng isolate (và từng vị trí edge). Giá trị khác → 503 `lead-store-unsupported`. Chưa có kho bền, chưa có binding (xem "Giới hạn đã biết").
- Không retry/outbox: POS lỗi thì chỉ báo `LỖI <mã>` trong Telegram, anh nhập tay.
- Thiếu `LEAD_IP_SALT` → vẫn rate limit, khoá HMAC-SHA256 (Web Crypto) bằng salt ngẫu nhiên sinh lần đầu dùng trong isolate (không đảo ngược được, không lưu IP thô).
- Rate limit, cầu dao, giữ chỗ submission_id chỉ đúng trong một isolate (store bộ nhớ): giới hạn đã biết, xem "Giới hạn đã biết".
- Logic `src/lib/lead/**` chỉ dùng Web API chuẩn (Request/Response, fetch, URL, `crypto.subtle`, `crypto.getRandomValues`/`randomUUID`, TextEncoder), không `node:*`, không đọc env toàn cục: handler nhận `env` qua tham số.
- `src/pages/api/lead.ts` là adapter mỏng: env lấy từ `locals.runtime.env` (Cloudflare) nếu có, không thì `process.env` (có guard `typeof process`); không dùng `import.meta.env` (Vite nhúng giá trị vào bundle lúc build). IP: chỉ `context.clientAddress`, không đọc header IP; không có thì `null`. Chạy `astro dev` cục bộ thì export env trong shell; file `.env` không được nạp vào `process.env`.
- Nhánh này vẫn build bằng `@astrojs/vercel` (chưa đổi `astro.config.mjs`/`package.json`); chuyển sang `@astrojs/cloudflare` là việc riêng.
- Mỗi request POS timeout 4 s, Telegram 5 s (kể cả lúc đọc trả lời), bằng `AbortController` + `setTimeout`, timer luôn được `clearTimeout` (`timeout.ts`). Không dùng `AbortSignal.timeout`: trên Node 22 timer của nó không giữ event loop, `node --test` thoát sớm và huỷ test. Tối đa 3 request POS + 1 Telegram nối tiếp. Huỷ stream body không bao giờ được `await`.
- CI chạy `pnpm test` trên Node 22.23.5. Chạy thử cục bộ bằng đúng phiên bản đó, Node 24 chỉ để so.
- SĐT dán từ Danh bạ iOS/WhatsApp có ký tự bidi ẩn bị từ chối, kèm lỗi theo trường. Chấp nhận, vì cùng quy tắc chặn giả dòng.
- Cầu dao: đọc, đếm, mở là các lệnh store riêng. Với store bộ nhớ (một isolate) chỗ đua tệ nhất là hai cảnh báo "vừa mở"; store D1/KV phải gộp thành một lệnh.
- `/cam-on` hiện nằm trong sitemap: muốn lọc phải sửa `astro.config.mjs`, file đang khoá; đã ghi ở "Việc nối sau".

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
