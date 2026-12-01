# Fable trước-plan — agent fable (COUNSEL), model anthropic/claude-fable-5-2:high, job FablePrePlan, 2026-12-01

**Model:** `anthropic/claude-fable-5-2` (theo ngữ cảnh phiên). Tôi không tự đọc được thinking level, Main cần đối chiếu `cfg://modelRoles`. Tôi chỉ đọc repo, 4 file đầu vào, OpenAPI official trên `docs.pancake.biz`, docs Vercel/Google và metadata repo/PR qua `gh` (chỉ đọc); không gọi API POS, không sửa file.

## Verdict: GO-with-conditions cho hướng plan

Không có điểm nào chặn việc viết plan. Sáu điều kiện plan phải mang theo:

1. Schema dùng `Offer` đơn, không dùng `AggregateOffer` (mục 5).
2. Ghi POS nằm sau cờ tắt mặc định và cổng xác minh; trước đó chỉ gọi là "kênh nhận tạm" (mục 2).
3. Có bảng sổ check cũ → mới; kiểm tra "không egress thật" chuyển sang phía server (mục 7).
4. Danh sách "cần anh gật" bổ sung: gói Vercel Pro, kho Neon, region, pháp lý/consent, số phận newsletter, sơ đồ URL, quy tắc gom, địa chỉ/giờ, một lần đọc POS có key.
5. Đo đổi giá → live là điều kiện nghiệm thu cutover catalog (Astra 2).
6. Đợt cutover gỡ hết nội dung template bịa (mục 8).

## 1. Lead bền

**Khuyến nghị**
- **Kho:** Postgres Neon qua Vercel Marketplace, vùng Singapore; function cũng ghim `sin1`. Một bảng `leads` với `submission_id` unique, mã tiếp nhận, nguồn, trạng thái riêng cho Telegram và POS, số lần thử, `pos_customer_id`.
- **Luồng:** validate → INSERT → trả OK kèm mã → `waitUntil` thử ngay Telegram và POS song song, không cái nào chặn cái nào.
- **Worker:** endpoint có secret quét bản ghi tồn, backoff; quá N lần thì chuyển "cần người xử lý" và cảnh báo. Trigger bằng Vercel Cron 5 phút, cần gói Pro vì Hobby chỉ cho 1 lần/ngày.
- **Idempotency:** cả hai. Client sinh UUID khi mở form; server thêm khóa mềm hash(SĐT chuẩn hóa + mẫu + ghi chú) trong 10 phút cho trường hợp không JS hoặc reload.
- **Chống trùng customer:** phân ba kết quả (thành công / lỗi chắc chắn / không rõ). Luôn tra `GET customers?search=<SĐT>` và so khớp chính xác `phone_numbers` trước khi tạo; lưu `pos_customer_id` ngay khi có; khóa theo SĐT để hai lead cùng số không tạo hai khách.
- **Chống trùng note:** ghi mã tiếp nhận vào `message`; khi lần trước "không rõ" thì đọc `load_customer_notes` tìm mã trước khi ghi lại.
- **Telegram:** không có idempotency, nên chấp nhận gửi ít nhất một lần, có mã để nhận ra trùng. "Đúng 1 record" chỉ cam kết cho POS.
- **Đối soát:** job ngày so kho ↔ `message_id` Telegram ↔ note POS có mã, gửi digest "N lead, 0 tồn"; tồn quá 15 phút thì cảnh báo.

**Test bắt buộc**
- Kho lỗi → không trả OK, hiện Zalo/hotline.
- Telegram OK + POS sập → POS hồi → đúng 1 khách, 1 note.
- Customer ghi rồi timeout → retry không tạo khách thứ hai; tương tự cho note.
- Hai request cùng `submission_id` song song → 1 dòng, 1 mã.
- Hai lead khác nhau cùng SĐT → 1 khách, 2 note.
- SĐT đã có trên POS ở dạng `+84`/có dấu cách → không tạo mới.
- Function chết sau INSERT → worker giao.
- 429 → backoff; 4xx → dừng retry và cảnh báo.
- Key canary không xuất hiện trong bundle, log, response.
- Cờ ghi tắt → lead "giữ"; bật → xả đúng một lần.
- Đối soát phát hiện một note bị thiếu cố ý.
- p95 với mock tiêm trễ 0,6–1,2 s/lệnh, ghi rõ "đo trên mock".

**Rủi ro**
- p95 < 5 s sát nút: 3–4 lệnh POS nối tiếp ở mức 0,6–1,2 s/lệnh (số spike, đo từ box, không phải từ Vercel). Lần đầu nên bỏ bước đọc note.
- Neon ngủ thì có cold start (chưa đo).
- `/api/lead` công khai trong khi OpenAPI không có DELETE customer, nên rác vào POS không gỡ được bằng API. Cần honeypot, rate limit và cầu dao tổng (vượt ngưỡng/giờ thì giữ lại, chỉ báo Telegram).

**Phương án khác**
- Upstash Redis: nhanh, nhưng yếu ở ràng buộc unique và truy vấn đối soát.
- Private Blob: không có claim nguyên tử, không hợp outbox.
- QStash: chỉ đáng thêm nếu ở lại Hobby, và vẫn cần kho.

**Anh quyết:** kho (mặc định Neon); lên Pro; ngưỡng cầu dao; thời hạn lưu PII (tôi đề xuất xóa sau 90 ngày kể từ khi POS đã nhận).

## 2. API ghi POS

**Khuyến nghị:** path/payload đã có trong OpenAPI official, nhưng hành vi thật thì chưa ai kiểm:
- `POST /shops/{id}/customers`: bắt buộc `name`, `phoneNumber`; trả `data.id`.
- `POST …/customers/{id}/create_note`: trường `message`.
- `GET …/load_customer_notes` và `GET customers?search=`.

Plan nên:
- Viết adapter theo OpenAPI, ghim trích đoạn làm contract fixture, mock kiểm request theo schema.
- Đặt cờ `LEAD_POS_WRITE` mặc định `off`: lead nằm ở trạng thái "giữ" (kho + Telegram), đúng Astra 1.
- Mở cổng bằng một khách test khi anh cho phép, kiểm sáu điểm:
  1. Response có `data.id`.
  2. Hành vi khi trùng SĐT, có và không có `createType` (ví dụ docs ghi `"force"`, nghĩa chưa rõ).
  3. `search` có tìm thấy ngay sau khi tạo không.
  4. Note hiện ở đâu trên màn hình sale.
  5. Tạo khách có kích hoạt tự động hóa nào không (tin nhắn, phân công).
  6. Mức 429 và thời gian mỗi lệnh từ `sin1`.
- Qua cổng thì bật cờ, worker xả lead đang giữ.

**Rủi ro:** bản ghi test không xóa được qua API, anh phải xóa tay.

**Anh quyết:** thời điểm cho ghi thử; có tách key ghi khỏi key build không.

## 3. Build guard và snapshot

**Khuyến nghị:** đồng ý mặc định trong brief, thêm bốn điểm.
- **Key chỉ ở env Production.** Preview, dev, CI dùng snapshot, vì build preview chạy code của PR và key này có quyền ghi.
- **Chống lộ key.** Retry 3 lần có timeout rồi mới FAIL; không log URL vì key nằm trong query. Test bằng key canary: grep log build, `dist`, snapshot phải ra 0.
- **Ngưỡng hai lớp** (các con số là đề xuất):
  - Lớp cứng theo tập: đủ trang (tổng item = `total_entries`), đủ field, không variation chưa map, mọi mẫu đang bán còn ít nhất 1 variation. Mẫu biến mất thì FAIL cho tới khi có PR đánh dấu ngừng kèm redirect.
  - Lớp mềm so snapshot: số variation dưới 80% thì FAIL; giá "từ" của một mẫu lệch quá 30% hoặc dưới 10.000 đ thì FAIL (bắt gõ nhầm).
- **Cập nhật snapshot.** Build production xuất `/catalog-public.json` (projection công khai, không `display_id`, không nhà cung cấp). Job tuần tải file đó từ site live, không cần key, rồi mở PR. Chưa tự merge trước khi có ủy quyền (Astra 3). Cảnh báo khi snapshot cũ quá 30 ngày.

**Rủi ro:** TSV của spike không có `id` và URL ảnh, nên snapshot đầy đủ đầu tiên cần một lần đọc có key lúc cook.

**Phương án khác:** lấy mốc là build đang live; tự cập nhật nhưng trôi dần, nên tôi không chọn làm mốc chính.

**Anh quyết:** hai ngưỡng; ai được bật cờ dùng snapshot cho production.

## 4. Gom mẫu

**Khuyến nghị:** khớp theo tên chuẩn hóa → mẫu, slug ghim trên mẫu. Không dùng `display_id` làm khóa, vì:
- Cùng đuôi mã trỏ tới mẫu khác nhau: `GCF011` là 3 mẫu, `GCF019` và `GCF010` mỗi mã 2 mẫu.
- Hai mã có tiền tố "Sao chép", và sale sửa được mã.

Ngoại lệ thì ghim theo `id` variation của POS. Kèm golden test chia đúng 101 dòng.

Quy tắc mặc định:
- **Gộp im lặng:** khác nhà cung cấp, chính tả, từ đồng nghĩa.
- **Cùng trang, hiện như lựa chọn có nhãn, giá, ảnh riêng:** khác màu, khác size.
- **Tách trang:** khác kết cấu hoặc chất liệu.

| Cặp trong spike | Mặc định |
|---|---|
| Xe quầy cafe / café | Gộp, từ 2.972.000 đ |
| Camping / màu sáng / size L | Gộp 1 mẫu |
| 3 mảnh xám / đen | Gộp |
| 3 mảnh ống vuông | Tách |
| Bắn lưới / màu trắng | Gộp |
| Bắn lưới vuông chữ thập | Tách |
| Giả dày / màu lạ | Gộp |
| Inox lưng thấp (lùn) / thấp, lò xo lùn / thấp | Gộp |

Tôi chạy thử quy tắc này trên TSV: chuẩn hóa ra 34 nhóm, gộp màu/size còn **29 mẫu** (21 ghế, 6 bàn, 1 xe quầy, 1 phụ kiện).

**Variation chưa map:** giữ FAIL theo brief, nhưng giảm tần suất. Tên chuẩn hóa trùng mẫu đã có thì tự nhập vào mẫu đó; chỉ tên thật sự mới mới FAIL, kèm cảnh báo Telegram và bot mở PR đề xuất map.

**Rủi ro:** gộp sai thì trang hiện giá của sản phẩm khác. "Từ X" lấy min giữa các nhà cung cấp (ghế inox cao lưới 108.000 so với 130.000), sale phải bán được đúng giá đó.

**Phương án khác:** "cách ly có báo động": build tiếp, không đăng mã mới, FAIL khi vượt N mã hoặc quá 7 ngày. Cách này trái chữ brief nên tôi không đặt làm mặc định.

**Anh quyết:**
- Bảng trên.
- Ghế inox là 4 mẫu (cao/thấp × lưới/vải) hay ít hơn.
- Sơ đồ URL, phải chốt trước khi ghim slug. Tôi đề xuất trang hub cộng 4 trang danh mục; nhóm con chỉ thành URL khi có từ 3 mẫu.
- Mã công khai của mẫu dùng trong tin Zalo.

## 5. Schema

**Khuyến nghị**
- **Offer:** dùng `Offer` đơn với `price` = giá thấp nhất đang hiển thị, `VND`, `url` canonical. Docs Google ghi rõ: "Don't use AggregateOffer to describe a set of product variants".
- **Trường bỏ:** `availability` (không lộ tồn kho) và `brand` (hàng lấy từ nhà cung cấp).
- **Validator:** `structured-data-testing-tool` không cập nhật từ 2022, bỏ. Dùng `schema-dts` cho kiểu lúc compile, cộng `node:test` trên `dist`:
  - Mỗi trang sản phẩm đúng 1 Product.
  - Giá trong ld+json = giá hiển thị = min của catalog.
  - URL trong BreadcrumbList tồn tại trong `dist`.
  - Mọi URL thuộc host `www`.
- **Rich Results Test:** chỉ là bằng chứng phụ sau deploy.
- **LocalBusiness:** phát `Organization` (tên, url, số 0799169486) cho tới khi anh xác nhận địa chỉ và giờ. `lien-he.astro:14-36` có 3 địa chỉ và giờ mở cửa nhưng không rõ nguồn.

**Phương án khác:** `ProductGroup` + `hasVariant`. Đầy đủ hơn cho size/màu, nhưng tốn công và site không có checkout nên lợi ích thấp.

**Anh quyết:** địa chỉ và giờ thật; có khai `InStock` không.

## 6. Rebuild

**Khuyến nghị**
- **Webhook:** docs official có loại `products`, bật trong Cài đặt → Webhook/API, đặt được header bí mật. Handler lấy catalog, so hash projection công khai với build live; khác thì gọi Deploy Hook, ghi hash vừa kích để không dội deploy.
- **Cron 24h:** dùng Vercel Cron vì URL hook nằm sẵn trong Vercel, và lịch ngày chạy được cả trên Hobby.
- **Dự phòng:** nếu webhook không bắn khi đổi giá, quét hash mỗi 15–60 phút.
- **Đo:** build xuất `/build-info.json` (giờ lấy catalog, hash). Script poll trang live tới khi thấy giá mới; T0 là lúc anh hoặc sale lưu giá trên POS. Cần ít nhất 3 mẫu, cộng một lần POS lỗi để chứng minh bản cũ còn live.

**Rủi ro**
- Schema chỉ có một `webhook_url` cho cả shop; bật có thể đè tích hợp đang dùng.
- Chưa rõ webhook có bắn khi chỉ đổi giá hay không.

**Anh quyết:** kiểm webhook hiện tại rồi cho bật; chọn sản phẩm để đổi giá thử.

## 7. Chia đợt PR

**Khuyến nghị:** sáu PR xếp chồng, mỗi PR base vào nhánh PR trước; PR đầu base vào `cursor/verify-skill-noithatminhphuc-d11f`.

| PR | Nhánh | Nội dung |
|---|---|---|
| 1 | `ph/bg-01-catalog-core` | Thư viện thuần: đọc POS, whitelist, guard, gom/map, fixture, test |
| 2 | `ph/bg-02-catalog-cutover` | Trang tĩnh, bỏ Sanity, domain `www`, sitemap, schema, redirect, CSP, nút Zalo cơ bản, gỡ nội dung template |
| 3 | `ph/bg-03-chinh-sach` | Hai trang chính sách, để anh soát chữ riêng |
| 4 | `ph/bg-04-lead` | Kho, outbox, `/api/lead`, form, trang cảm ơn, Zalo chép tin, đếm lượt bấm, nguồn lead, bỏ Formspree |
| 5 | `ph/bg-05-rebuild` | Hook, cron, bot snapshot, đo đổi giá |
| 6 | `ph/bg-06-blog` | Content collections, cổng QA, hành trình từ bài viết tới lead |

- **Nguồn lead thuộc PR 4**, không để tới đợt blog, vì schema lead cần trường nguồn từ đầu.
- **PR 5 phải xong và đo trước khi nghiệm thu cutover production** (Astra 2). Có thể đổi chỗ với PR 4 nếu anh ưu tiên.
- **Không merge tiếp vào nhánh PR #1.** Khi #1 vào main: `gh pr edit --base main` cho PR kế tiếp, dùng merge commit. Repo đang tắt xóa nhánh sau merge nên GitHub không tự retarget.

**Bộ verify:** plan cần bảng sổ ánh xạ từng check id cũ → giữ / thay bằng / bỏ có lý do, và cổng "số check mức bug không giảm".
- `contact-action-configured` → form post cùng origin `/api/lead`.
- `contact-valid-submit` → mock Telegram và mock POS nhận đúng field và mã, đúng một lần.
- `no-real-lead-egress` → hiện chỉ chặn ở trình duyệt, trong khi egress mới nằm ở server. Thay bằng: env trỏ base URL về mock, key canary, và chặn kết nối ngoài loopback trong tiến trình app.
- `catalog-*` → so đúng tập URL với map trên fixture snapshot.
- Thêm bước build và kiểm `dist`: sitemap, schema, grep `BQ|BTD|HL|PAK|Sao chép|sanity|formspree|.vn`.
- Sửa `LEAD_HOST_PATTERNS`: mẫu `/pancake/i` đang bắt cả ảnh `content.pancake.vn`.

**Anh quyết:** newsletter footer. Tôi đề xuất bỏ, vì chỉ thu email, không có nơi nhận, và không tạo được khách POS do thiếu SĐT. Hai check `newsletter-*` thay bằng "mọi form chỉ post về `/api/lead`".

## 8. Mâu thuẫn và điểm mù

**Lệch với 5 điều kiện Astra**
- **Astra 4:** brief không có checkbox đồng ý, thời hạn lưu, ai được xem, và chưa có xác nhận kế toán về thông báo TMĐT cho mô hình catalog + báo giá. Đây là cổng trước khi public, không chặn code.
- **Astra 1:** "lead tới POS < 5 s" đo trên mock chỉ chứng minh đường ống; plan không được ghi là "lead đã vào POS".
- **"Telegram trước rồi POS":** nên hiểu là thứ tự ưu tiên, không phải phụ thuộc. Chạy nối tiếp vừa trái "retry độc lập" vừa ăn vào ngân sách 5 s.
- **Astra 2:** brief chỉ đếm số URL sitemap; Astra đòi đúng tập URL và redirect URL cũ.
- **Astra 5:** lượt bấm Zalo phải báo riêng, không gộp vào lead.

**Điểm mù**
- **Nội dung template bịa** trái chính sách 1 năm: "bảo hành 5 năm", "miễn phí toàn quốc", "gỗ thật 100%", "10 năm kinh nghiệm", testimonial mẫu. Có ở `index.astro:28,82-83,140-151`, `WhyChooseUsSection.astro:6-12`, `Footer.astro:51`, `BaseLayout.astro:15`, `[slug].astro:213-219`.
- **Toàn bộ 8 trang đang `prerender = false`**, tức chưa tĩnh.
- **Chưa có CI:** repo không có `.github`, nên "cổng QA" cho blog phải dựng mới.
- **CSP trong `vercel.json`** sẽ chặn GA4 và còn cho phép host Sanity.
- **Còn neo `.vn`:** `astro.config.mjs:11` và `robots.txt`.
- **Trang sản phẩm mỏng:** POS không có mô tả, cần overlay Markdown.
- **Zalo điền sẵn tin** chưa chắc được; nên mặc định là chép tin + mở chat, thử trên điện thoại thật.
- **Site live vẫn đang mất lead** cho tới khi PR #1 vào main (theo roadmap; tôi không kiểm lại live).

## Điểm chặn

Chặn cook hoặc production, không chặn plan:

1. Gói Vercel: Pro cho cron dày và dùng thương mại.
2. Gật kho Neon và region `sin1`.
3. Một lần đọc POS có key để sinh snapshot đủ `id` và ảnh.
4. Cho phép ghi thử POS (cổng mục 2).
5. Pháp lý và consent (Astra 4).
6. Chốt quy tắc gom và sơ đồ URL trước khi ghim slug.
7. Kiểm webhook POS hiện có.
8. Token/chat Telegram, GSC/GA4.
9. PR #1 vào main.

## Giả định

- Lượng lead thấp, khoảng vài chục mỗi ngày (cao). Nếu lớn hơn nhiều thì cân nhắc thêm hàng đợi.
- `waitUntil` chạy được trong endpoint Astro trên Vercel (trung bình). Nếu không, đợi lần giao đầu rồi mới trả OK.
- POS đặt gần Việt Nam nên `sin1` là vùng tốt (trung bình); cần đo.
- Bộ verify không chạy được `astro preview` với adapter Vercel (trung bình-cao), nên giữ `astro dev` cho hành trình và kiểm `dist` riêng.

## Đã kiểm và suy luận

**Đã kiểm**
- OpenAPI POS: các path customer/note, 429 `error_code 106`, webhook `products`, không có DELETE customer.
- Vercel: Hobby cron 1 lần/ngày.
- Google: câu về AggregateOffer.
- Blob private đã GA ngày 30/6/2026 (chỉ thấy qua tiêu đề changelog trong kết quả tìm kiếm, chưa mở trang).
- npm: ngày cập nhật của hai gói validator.
- Repo: private, PR #1 draft "do not merge", các `file:line` nêu trên.
- Phân nhóm 101 dòng TSV.

**Suy luận**
- Hành vi thật của POS khi ghi.
- Webhook có bắn khi đổi giá không.
- Cold start Neon.
- Zalo điền sẵn tin.
- Mỗi shop chỉ có một webhook URL.