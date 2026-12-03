# Nghiên cứu 01: Pancake POS Open API (catalog, lead, webhook)

Ngày: 2026-12-01. Chỉ đọc tài liệu công khai, không gọi API bằng key.

## Nguồn

- Tài liệu chính thức, bản chuẩn: https://pos.pancake.vn/developers/api/en. `https://api-docs.pancake.vn/` chuyển hướng 301 → `https://docs.pancake.biz/pos/api/` → 301 → trang này (đã kiểm bằng `curl -IL`).
- Bản cho AI (cùng nội dung): https://pos.pancake.vn/developers/api/llms-full.txt. Bản tiếng Việt: https://pos.pancake.vn/developers/api/vi/llms.txt.
- Các trang đã đọc:
  - Tổng quan: https://pos.pancake.vn/developers/api/en/overview.md
  - Xác thực: https://pos.pancake.vn/developers/api/en/authentication.md
  - Lỗi và giới hạn: https://pos.pancake.vn/developers/api/en/errors.md
  - Nhận webhook: https://pos.pancake.vn/developers/api/en/webhooks.md
  - API cấu hình webhook: https://pos.pancake.vn/developers/api/en/webhook.md
  - Sản phẩm: https://pos.pancake.vn/developers/api/en/product.md
  - Khách hàng: https://pos.pancake.vn/developers/api/en/customer.md
  - Data models: https://pos.pancake.vn/developers/api/en/schemas.md
- Độ tin cậy: đây là tài liệu của chính Pancake. Tuy vậy, nhiều trường chỉ được mô tả một dòng ("Search keyword", "Create type"), nên mục nào tài liệu không nói rõ đều được ghi là chưa xác minh. Không tìm thấy changelog hay phiên bản của Open API, nên tài liệu có thể đổi mà không báo trước.

## Kết luận chính (đọc trước)

1. Catalog: dùng `GET /shops/{SHOP_ID}/products/variations`, phân trang bằng `page_size` và `page_number`. Có thể lọc theo khoảng thời gian cập nhật bằng `start_time_update` và `end_time_update`. Không có tham số tên `updated_since`.
2. Lead: tạo khách bằng `POST /shops/{SHOP_ID}/customers` (body `name`, `phoneNumber`), ghi chú bằng `POST .../customers/{CUSTOMER_ID}/create_note`. Không có idempotency key. Tài liệu không xác nhận POS tự chặn trùng số điện thoại, nên `/api/lead` phải tự tìm khách theo SĐT trước khi tạo.
3. Webhook: có loại `products` (sản phẩm được tạo hoặc cập nhật) và `variations_warehouses` (tồn kho đổi). POS không ký HMAC; chỉ gửi kèm header tĩnh do shop tự cấu hình. Webhook chỉ thử lại 2 lần, nên vẫn cần cron làm lưới an toàn.
4. Không có sandbox. Nên dùng một shop test riêng.

## 1. `GET /shops/{SHOP_ID}/products/variations` (danh sách sản phẩm)

Nguồn: https://pos.pancake.vn/developers/api/en/product.md (mục "Product list"), https://pos.pancake.vn/developers/api/en/overview.md#pagination, https://pos.pancake.vn/developers/api/en/schemas.md (mục Variation và Product).

**Đã xác minh: phân trang**
- Tham số là `page_size` và `page_number`.
- Response trả `data[]`, `page_number`, `page_size`, `total_entries`, `total_pages`. Ví dụ trong tài liệu có `page_size: 30` và `total_pages: 26`.
- Cách đọc hết danh sách: tăng `page_number` cho tới `total_pages`.

**Chưa xác minh: phân trang**
- Giá trị `page_size` tối đa cho endpoint này. Trang errors chỉ khuyên "prefer a large `page_size`".

**Đã xác minh: bộ lọc hữu ích**
- `search`
- `product_status` (`locked` / `not_locked`)
- `category_id[]`
- `variation_ids[]`
- `startDate` / `endDate`: thời điểm tạo, kiểu integer
- `start_time_update` / `end_time_update`: thời điểm cập nhật, kiểu integer. Đây là bộ lọc thay cho "updated_since".

**Chưa xác minh: bộ lọc**
- Đơn vị của `start_time_update`. Tài liệu chỉ ghi "integer". Trang tổng quan nói đơn hàng dùng unix timestamp, nên [INFERENCE] đây cũng là unix giây.

**Đã xác minh: trường của mỗi bản ghi variation (theo ví dụ response)**
- `id`: UUID của variation
- `display_id`
- `product_id`
- `fields[]` gồm `{id, name, value}`
- `images[]`: mảng URL
- `retail_price`, `price_at_counter`, `retail_price_by_currency[]`, `price_table[]`, `wholesale_price`
- `is_hidden`, `is_locked`, `is_sell_negative_variation`
- `remain_quantity`, `variations_warehouses[]`
- `barcode`, `keyword`, `size`
- `inserted_at`, `updated_at`

**Đã xác minh: object `product` lồng trong mỗi variation**
- `name`, `display_id`, `image` (một URL)
- `categories[]`, `tags[]`
- `is_published`
- `note`, `note_product`
- `product_attributes[]`
- `inserted_at`

**Đã xác minh: schema Variation**
- Có thêm `custom_id` (mã SKU tự đặt) và `is_removed`.
- `is_hidden` được mô tả là "Store cake status variation", nghĩa là trạng thái hiển thị trên kênh web StoreCake, không phải trạng thái xoá.
- `is_published` của Product là "Store cake status".

**Chưa xác minh: trường và hành vi**
- Response của endpoint danh sách có trả `is_removed` không: ví dụ không có trường này, chỉ schema có.
- Endpoint danh sách có tự loại variation hoặc sản phẩm đã xoá không.
- Cấu trúc phần tử trong `product.categories`: ví dụ là mảng rỗng. Cây danh mục lấy riêng qua `GET /shops/{SHOP_ID}/categories`, trả `{id, text, nodes[]}`.

**Đã xác minh: đơn vị tiền (quan trọng)**
- Giá sản phẩm dùng đơn vị lưu của `currency` của shop, lấy từ `GET /shops`.
- Nếu shop dùng `VND`, giá là số đồng nguyên.
- Nếu shop dùng `VND100` (mã nội bộ của POS), mọi giá đều nhân 100, nên phải chia 100 trước khi hiển thị.
- Nguồn: https://pos.pancake.vn/developers/api/en/overview.md#money-amounts

**Đã xác minh: endpoint khác**
- Chi tiết sản phẩm: `GET /shops/{SHOP_ID}/products/{PRODUCT_SKU}`, nhận SKU hoặc ID.
- Ẩn/hiện sản phẩm: `PUT /shops/{SHOP_ID}/products/update_hide`.

**Gợi ý cho bản build tĩnh**
- Lọc theo `is_hidden`, `is_locked` và `product.is_published`.
- Đọc giá từ `retail_price` và quy đổi theo `currency` của shop.
- Ảnh có thể là URL ngoài, ví dụ trong tài liệu dùng cf.shopee.vn, nên cân nhắc tải về lúc build.

## 2. Tạo khách hàng và chống trùng

Nguồn: https://pos.pancake.vn/developers/api/en/customer.md, https://pos.pancake.vn/developers/api/en/errors.md#retries, https://pos.pancake.vn/developers/api/en/schemas.md (mục Customer).

**Đã xác minh: tạo khách**
- Gọi `POST /shops/{SHOP_ID}/customers`.
- Trường bắt buộc: `name`, `phoneNumber` (camelCase, một chuỗi).
- Trường tuỳ chọn: `createType` (ví dụ `"force"`), `dateOfBirth`, `last_order_at` (unix), `shop_customer_address[]` gồm `{full_address, full_name, phone_number}`.
- Response: `data` là object Customer, có `id`, `customer_id`, `phone_numbers[]`, `tags[]`, `notes[]` và các trường khác.

**Đã xác minh: tìm khách**
- Gọi `GET /shops/{SHOP_ID}/customers`.
- Tham số: `page_size`, `page_number`, `search` ("Search keyword"), `customer_ids` (phân tách bằng dấu phẩy), `start_time_updated_at` / `end_time_updated_at`, `start_time_inserted_at` / `end_time_inserted_at`.

**Chưa xác minh: tìm khách**
- `search` của danh sách khách có khớp theo SĐT không. Tài liệu chỉ ghi "Search keyword". Trong khi đó, `search` của danh sách đơn hàng ghi rõ "Phone number, name of customer, note" (llms-full.txt), và báo cáo khách `GET /shops/{SHOP_ID}/customer_analytics/report?search=` ghi "by customer name or phone number" (https://pos.pancake.vn/developers/api/en/statistics-customer-analytics.md).
- Cách nên làm: gọi `search=<SĐT>`, sau đó tự so khớp chính xác với `phone_numbers[]` sau khi chuẩn hoá số (bỏ dấu cách, đổi `+84` thành `0`).

**Chưa xác minh: POS có tự chặn trùng SĐT không**
- Tài liệu không nói gì về việc này.
- Ví dụ request có `createType: "force"` mà không giải thích; bản tiếng Việt chỉ ghi "Loại tạo".
- [INFERENCE] Có thể khi không gửi `force`, POS sẽ kiểm tra trùng. Chưa xác minh, không được dựa vào điều này.

**Đã xác minh: tránh tạo trùng khi thử lại**
- Trang errors viết: "A write (`POST`) that failed with a network error or timeout: check whether the record was created before sending it again, to avoid duplicates."

**Đã xác minh: tag**
- Không có trong body tạo khách.
- Có trong `PUT /shops/{SHOP_ID}/customers/{CUSTOMER_ID}`, body `{customer: {tags: string[], ...}}`, ví dụ `"tags": ["Hay hoàn"]`.

**Chưa xác minh: tag**
- PUT có ghi đè toàn bộ mảng `tags` hay `notes` khi chỉ gửi một phần.

**Không có trong tài liệu**
- external id hoặc custom field cho Customer. Schema Customer không có `custom_id` (khác với Product và Variation, vốn có `custom_id`). Các trường gần nhất là `referral_code` (do POS sinh) và `tags`.

**Chưa xác minh: ID nào dùng cho `{CUSTOMER_ID}`**
- Response có hai UUID khác nhau: `id` và `customer_id`.
- [INFERENCE] `id` là ID khách trong shop, vì endpoint point_logs gọi tham số là `shop_customer_id`. Cần thử trên shop test.

## 3. Ghi chú khách hàng

Nguồn: https://pos.pancake.vn/developers/api/en/customer.md (các mục "Add note" và "List of notes").

**Đã xác minh: tạo note**
- Gọi `POST /shops/{SHOP_ID}/customers/{CUSTOMER_ID}/create_note`.
- Body: `message` (string), cùng các trường tuỳ chọn `images[]` (`url`, `preview_url`, `name`, `image_data`), `order_id` (integer), `conversation_id`, `page_id`. Không trường nào được đánh dấu bắt buộc.
- Response chỉ có `{ "success": true }`, không trả về ID của note.

**Đã xác minh: liệt kê note**
- Gọi `GET /shops/{SHOP_ID}/customers/{CUSTOMER_ID}/load_customer_notes`.
- Response: `{ customer_notes: [ { notes: [ {id, message, images, created_at (unix), updated_at, order_id, created_by{uid, fb_id, fb_name}, edit_history} ] } ] }`. Lưu ý response này không có trường `success`.
- Ngoài ra, object Customer (chi tiết và danh sách) cũng có `notes[]` gồm `{id, message, images}`.

**Chưa xác minh**
- `conversation_id` và `page_id` có thật sự tuỳ chọn khi khách không đến từ Pancake Page không: ví dụ có gửi cả hai.

**Cách đối soát và kiểm trùng (dựa trên các endpoint trên)**
- Ghi mã tiếp nhận vào `message`, ví dụ `[LEAD-ABC123] ...`.
- Trước khi ghi lại note, gọi `load_customer_notes` và tìm chuỗi mã đó.
- Vì `create_note` không trả ID note, cách duy nhất để xác nhận note đã được ghi là đọc lại danh sách.

## 4. Webhook của POS

Nguồn: https://pos.pancake.vn/developers/api/en/webhooks.md, https://pos.pancake.vn/developers/api/en/webhook.md, https://pos.pancake.vn/developers/api/en/schemas.md#webhookproductresponse.

**Đã xác minh: các loại webhook**
- `products`: "A product is created or updated". Payload `WebhookProductResponse` = `{ data: { record: Product, success } }`. Object Product chứa `variations[]`, và mỗi variation có `retail_price`.
- `variations_warehouses`: tồn kho của variation thay đổi.
- `customers`: khách được tạo hoặc cập nhật.
- `orders`, `einvoices`, `auto_call`.

**Chưa xác minh: webhook khi đổi giá**
- Sửa riêng giá variation có bắn webhook `products` không. Tài liệu chỉ nói "product ... updated"; [INFERENCE] là có. Nên kiểm trên shop test.

**Đã xác minh: nơi cấu hình**
- Trong giao diện POS: **Settings › Apps › Webhook/API**, tab **Webhook URL**.
- Hoặc qua API `PUT /shops/{SHOP_ID}` với body `{ shop: { webhook_enable, webhook_url, webhook_email, webhook_types[], webhook_partner, webhook_headers{} } }`.

**Đã xác minh: chữ ký và secret**
- POS không có chữ ký HMAC.
- POS chỉ gửi kèm các header tĩnh do shop cấu hình. Tài liệu khuyên: "Check the secret header you configured so it only accepts requests from POS."
- Tài liệu POS Apps ghi webhook kèm chữ ký HMAC theo từng app mới chỉ "Planned for phase 2" (https://pos.pancake.vn/developers/apps/en/data-access#background-tasks).

**Đã xác minh: cách giao webhook**
- POS gửi `POST` JSON và cần nhận `2xx` trong vòng 30 giây.
- Cùng một bản ghi có thể được gửi nhiều lần, nên bỏ qua bản cũ bằng ID và thời điểm cập nhật.
- Khi giao lỗi: POS email cho địa chỉ báo lỗi, thử lại sau 10 phút, rồi sau 30 phút nữa, sau đó dừng.
- Nếu server lỗi liên tục, POS tạm ngưng gửi. Nếu URL không hợp lệ, POS tắt webhook của shop.
- Để bù dữ liệu bị lỡ, tài liệu hướng dẫn đọc lại qua API, lọc theo thời điểm cập nhật.

**Hệ quả cho việc rebuild**
- Endpoint nhận webhook cần: kiểm header secret, trả `2xx` ngay, gom nhiều sự kiện rồi mới gọi deploy hook (debounce).
- Vẫn nên giữ cron định kỳ làm lưới an toàn, vì POS chỉ thử lại 2 lần rồi dừng, và có thể tự tắt webhook.

## 5. Rate limit, mã lỗi, idempotency

Nguồn: https://pos.pancake.vn/developers/api/en/errors.md, https://pos.pancake.vn/developers/api/en/authentication.md.

**Đã xác minh: rate limit**
- Giới hạn tính theo từng endpoint (ID bản ghi trong path không tính riêng).
- Với Shop key: tính chung cho cả shop, mọi key của shop dùng chung quota.
- Với Account key: tính theo cặp tài khoản + shop.
- Đọc (`GET`): dưới 30 request/giây. Ghi (`POST`, `PUT`, `DELETE`): dưới 100 request/giây.
- Vượt giới hạn: HTTP `429`, `error_code: 106`.

**Đã xác minh: mã lỗi**

| HTTP | Ý nghĩa |
|---|---|
| `400` | Thiếu tham số hoặc sai kiểu |
| `403` | Sai key (`error_code` `105`) hoặc không đủ quyền |
| `404` | Không tìm thấy shop hoặc bản ghi |
| `422` | Dữ liệu không qua kiểm tra nghiệp vụ |
| `429` | Vượt rate limit (`106`), hoặc sai key 20 lần trong 1 phút nên IP bị khoá 5 phút (`109`) |
| `5xx` | Lỗi server hoặc quá tải tạm thời |

- Body lỗi: `{success: false, message, error_code?, error?, message_code?, permission?}`. Nên xử lý theo `error_code`, không dựa vào `message`.

**Đã xác minh: thử lại**
- Với `429` và `5xx`: chờ tăng dần, ví dụ 1, 2, 4, 8 giây. Tôn trọng header `Retry-After` nếu có.

**Idempotency**
- Tài liệu không có header `Idempotency-Key` hay cơ chế tương tự. Cách duy nhất được nêu là kiểm tra bản ghi đã tạo chưa trước khi POST lại.

**Đã xác minh: bảo mật key**
- Key phải nằm ở server, đọc từ biến môi trường, không bao giờ đưa vào code trình duyệt.
- Với tích hợp website chạy nền, tài liệu khuyên dùng **Shop API key**, tạo ở **Settings › Apps › Webhook/API**, tab **API Key**.

## 6. Sandbox

- Không tìm thấy sandbox hay môi trường staging cho Open API. Trang tổng quan chỉ có một địa chỉ API là `https://pos.pages.fm/api/v1` (https://pos.pancake.vn/developers/api/en/overview.md).
- Có một gợi ý gần nhất, nhưng dành cho POS Apps: "Development mode runs against the real data of the open shop, so try a test shop first" (https://pos.pancake.vn/developers/apps/en/getting-started).
- Đề xuất ([INFERENCE]): tạo một shop POS riêng để test, có key riêng, và dùng nó để xác minh các mục chưa rõ ở trên.

## Đề xuất (xếp hạng)

1. **Chống trùng lead**, xếp theo thứ tự ưu tiên:
   - (a) Chuẩn hoá SĐT, gọi `GET customers?search=<SĐT>`, rồi so khớp chính xác với `phone_numbers[]`.
   - (b) Nếu chưa có khách thì `POST customers`, không gửi `createType: "force"`.
   - (c) Gọi `create_note` với mã tiếp nhận trong `message`.
   - (d) Nếu lỗi mạng hoặc timeout thì đọc lại khách và note trước khi thử lại.

   Gửi Telegram trước hoặc song song, để lead không bị mất khi POS lỗi. Đây là cách duy nhất khớp với hướng dẫn chính thức vì không có idempotency key.
2. **Đồng bộ catalog**:
   - Build đầy đủ: đọc `products/variations` theo trang tới `total_pages`, chạy tuần tự.
   - Thêm webhook `products` (có thể cả `variations_warehouses` nếu hiển thị tồn kho), endpoint nhận kiểm header secret rồi debounce và gọi deploy hook.
   - Thêm cron hằng ngày làm lưới an toàn.
   - Không cần đồng bộ từng phần bằng `start_time_update` vì site build lại toàn bộ.
3. **Giá**: đọc `currency` qua `GET /shops` lúc build và chặn build nếu đó không phải `VND` hoặc `VND100`. Nếu là `VND100` thì chia giá cho 100.

## Giới hạn của nghiên cứu này

- Không có key nên không kiểm được hành vi thật. Mọi điều trên chỉ dựa theo tài liệu.
- Ví dụ trong tài liệu POS có chỗ không thống nhất. Chẳng hạn, ví dụ response của "Customer detail" trả `data` là mảng, trong khi tên endpoint gợi ý một object.
- Không đọc Postman công khai vì đã có tài liệu chính thức.

## Câu hỏi còn mở (cần kiểm trên shop test)

1. `search` của `GET /customers` có khớp theo SĐT không? Nó khớp chính xác hay khớp một phần?
2. `createType` nhận những giá trị nào? Khi không gửi `force`, POS có trả `422` nếu SĐT đã tồn tại không?
3. `{CUSTOMER_ID}` là `id` hay `customer_id`?
4. `create_note` có bắt buộc `conversation_id` hoặc `page_id` không?
5. `start_time_update` tính bằng giây hay mili giây? `page_size` tối đa của `products/variations` là bao nhiêu? Danh sách có loại các variation `is_removed` không?
6. Sửa giá variation có bắn webhook `products` không?

Status: DONE_WITH_CONCERNS
Summary: Đã tìm và đối chiếu tài liệu chính thức của Pancake POS Open API cho cả 6 câu hỏi. Mỗi khẳng định có kèm URL. Còn 6 điểm tài liệu không nói rõ, chủ yếu là: tìm khách theo SĐT, ý nghĩa của `createType`, ID nào dùng trong path, và webhook khi đổi giá. Các điểm này cần kiểm trên shop test.
