# Câu hỏi cần anh quyết, việc cần anh gật

Mỗi câu đã có mặc định an toàn **đang áp trong plan**; anh đổi thì sửa phase tương ứng trước khi cook đợt đó.

## Câu hỏi (mặc định đã áp)

| # | Câu | Mặc định đã áp | Phase / đợt |
|---|---|---|---|
| Q1 | Kho lưu lead | Postgres Neon (Marketplace, vùng Singapore, function `sin1`); test logic PGlite, test race `embedded-postgres`. Phương án 2: Upstash Redis | 08 / 5 |
| Q2 | Quy tắc gom mẫu | Bảng 29 mẫu ở phase 02 (camping 3→1, 3 mảnh xám/đen→1, bắn lưới/màu trắng→1, giả dày/màu lạ→1, xe quầy cafe/café→1 "từ 2.972.000"; ống vuông, vuông chữ thập tách; inox = 4 mẫu). "Từ X" = min giữa các nhà cung cấp | 02 / 1 |
| Q3 | Sơ đồ URL | `/san-pham/` hub "Bàn ghế cafe" + 4 danh mục `/san-pham/{ghe-cafe,ban-cafe,xe-quay-cafe,phu-kien}/` + `/san-pham/<dm>/<slug>/`; nhóm con không thành URL | 02, 04 / 1–2 |
| Q4 | Ngưỡng chốt chặn | FAIL khi: mẫu biến mất, < 80% variation so snapshot, giá "từ" lệch > 30% hoặc < 10.000 đ, variation chưa map | 03 / 1 |
| Q5 | Production build khi POS lỗi | FAIL, bản cũ giữ live; snapshot cho production chỉ khi đặt `CATALOG_SOURCE=snapshot` | 03 / 1 |
| Q6 | Địa chỉ, giờ mở cửa | Ẩn 3 địa chỉ/giờ không rõ nguồn; schema `Organization` (không LocalBusiness) tới khi anh cung cấp | 04–05 / 2 |
| Q7 | Newsletter footer | Bỏ (chỉ thu email, không nơi nhận, không tạo được khách POS); check thay bằng `forms-post-same-origin` | 09 / 5 |
| Q8 | Domain `.vn` | Chỉ canonical/sitemap `.com`; 301 `.vn→.com` khi anh xác nhận sở hữu | 04 / 2 |
| Q9 | Cầu dao spam | > 30 lead/giờ hoặc > 100 lead ghi POS/ngày → giữ POS (dính, mở tay), chỉ Telegram + cảnh báo | 08 / 5 |
| Q10 | Lưu PII | Xoá tên/SĐT/ghi chú trong kho 90 ngày kể từ lúc nhận lead | 08 / 5 |
| Q11 | Schema giá | `Offer` đơn `price` = giá "từ", không `AggregateOffer`, không `availability`/`brand` | 05 / 2 |
| Q12 | Zalo điền sẵn | Chép tin vào clipboard rồi mở `zalo.me/0799169486` (không có tham số điền sẵn chính thức); lỗi → ô chữ + nút "Chép" | 09 / 5 |
| Q13 | Form đồng ý dữ liệu | Checkbox bắt buộc "Đồng ý để Minh Phúc dùng tên, SĐT để liên hệ báo giá" (Astra 4); chữ anh soát | 09 / 5 |
| Q14 | Snapshot mốc ai cập nhật | GitHub Action tuần tải `/catalog-public.json` từ live (không key) mở PR, không tự merge | 10 / 3 |
| Q15 | Thứ tự đợt | 1 core → 2 cutover → 3 rebuild (merge liền sau 2, đo đổi giá ngay trên live, không đạt thì Instant Rollback) → 4 chính sách → 5 lead → 6 blog | — |
| Q16 | Nâng Astro 6/7 | Không trong plan này (Astro 5 + `@astrojs/vercel` 9 dòng cuối, researcher-02); việc riêng | — |
| Q17 | Lọc variation | Ẩn khi `is_removed`/`is_hidden`/`is_locked`; **không** lọc theo `product.is_published` (trạng thái StoreCake) | 02–03 / 1 |
| Q18 | Captcha (Turnstile) cho form | Không (honeypot + rate limit HMAC-IP + cầu dao dính); bật nếu spam thật | 09 / 5 |
| Q19 | Tách key đọc (build) và key ghi (lead) | Dùng 1 key tới khi POS cho tạo key riêng; key chỉ ở env Production | 03, 08 |
| Q20 | "Mã sản phẩm" trong tin Zalo/lead | `slug` của mẫu (không lộ mã nhà cung cấp/`display_id`) | 02, 09 |
| Q21 | File công khai mới | `/catalog-public.json` (variation đang bán: id, tên chuẩn hoá, giá bán lẻ, fields, ảnh) và `/build-info.json` (giờ build, nguồn, giờ đọc catalog, hash, số variation, giá "từ" từng mẫu; thêm `schemaVersion`/`catalogSource`/`variationCount` theo Fable D10 — Phương Hoa chọn, chờ anh gật) — dùng cập nhật mốc không cần key và cảnh báo độ tươi | 10 / 3 |

### Chỗ plan khác chữ brief (đã nêu, không lệch phạm vi #42 — Fable sau-plan §2)
- Telegram và POS giao **song song, độc lập** (brief "Telegram trước rồi POS" hiểu là ưu tiên; khớp yêu cầu "retry độc lập").
- `Offer` đơn thay `AggregateOffer` (brief cho chọn); `Organization` thay `LocalBusiness` tới khi có địa chỉ thật.
- Bỏ newsletter footer (hệ quả bỏ Formspree); anh xác nhận ở PR đợt lead.
- Rebuild là đợt 3 (trước chính sách và lead) để đo đổi giá trên live ngay sau cutover; từ đợt 2 tới đợt 5 site live chỉ có Zalo/hotline + form cũ.
- p95 lead đo trên mock cục bộ; trên preview chờ A7.

## Việc cần anh gật (chưa làm, không tự làm)

| # | Việc | Cần cho | Ghi chú |
|---|---|---|---|
| A1 | Gói Vercel **Pro** | đợt 2 live, cron 5 phút đợt 5 | Hobby cấm dùng thương mại (vercel.com/legal/terms §4), cron 1 lần/ngày |
| A2 | Env Vercel **Production**: `PANCAKE_POS_SHOP_API_KEY`, `PANCAKE_POS_SHOP_ID` | đợt 2 live | key không đặt ở Preview |
| A3 | ~~Một lần đọc POS có key trên Mac mini~~ — thay bằng bản ghi đọc POS 01/12 06:01 (whitelist, không key) phát lại qua mock loopback + CLI thật (brief đợt 2 §3; `tests/fixtures/pos/replay-public-variations.mjs`) | đợt 2 | xong; production vẫn cần A2 |
| A4 | Env: `PUBLIC_GA4_ID`; quyền GSC (DNS) cho `www.noithatminhphuc.com` | đợt 2 cutover | |
| A5 | Kho lead Neon (Marketplace) → env `DATABASE_URL` (Production + Preview), region `sin1` | đợt 5 | |
| A6 | Cổng ghi thử POS (1 khách test, 6 điểm Fable §2 / phase 08) rồi bật `LEAD_POS_WRITE=on` | đợt 5 nhận lead vào POS | bản ghi test anh xoá tay |
| A7 | Env: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (lead + cảnh báo độ tươi), `CRON_SECRET` (≥ 32 ký tự chữ và số), `LEAD_IP_SALT`, `LEAD_POS_WRITE`; đo p95 trên preview (env preview trỏ POS mock) | đợt 3 (cảnh báo: Telegram + `CRON_SECRET`, chỉ Production), đợt 5 | thiếu Telegram → `/api/freshness-cron` trả 503 mỗi ngày |
| A8 | Bật webhook POS loại `products` → `https://www.noithatminhphuc.com/api/pos-webhook` (host `www`) + header `x-pos-webhook-secret` = env `POS_WEBHOOK_SECRET` (≥ 32 ký tự chữ và số; kiểm webhook đang dùng trước; đặt email báo lỗi) | đợt 3 | |
| A9 | Tạo Vercel Deploy Hook nhánh `main` → env `VERCEL_DEPLOY_HOOK_URL` (Production, Sensitive); cron trong `vercel.json` (2 mục mỗi ngày) tự có hiệu lực khi deploy | đợt 3 | |
| A10 | (bỏ — snapshot cập nhật không cần key, Red Team #13) | — | |
| A11 | Deploy (merge = deploy) từng đợt; PR #1 vào `main` | mọi đợt | |
| A12 | Pháp lý: thông báo TMĐT cho mô hình catalog + báo giá; ai xem lead; thời hạn lưu | trước khi form public | Astra 4 |
| A13 | Duyệt chữ 2 trang chính sách | đợt 4 | |
| A14 | Bật "Allow GitHub Actions to create and approve pull requests" (repo Settings) | đợt 3 (Action snapshot tuần) | Fable D13 |
| A15 | Chọn mẫu đổi giá thử + cách gây 1 lần build FAIL; gật 2 mục cron và 3 khoá `build-info`; quyết cherry-pick commit `tests/dist` lên PR #5 | đo đợt 3 | Fable D15, ngã rẽ 1, 5, 6 |

Env bỏ đi: `FORMSPREE_ENDPOINT` (đợt 5), `PUBLIC_SANITY_PROJECT_ID`, `PUBLIC_SANITY_DATASET` (đợt 2). Env build mới (Production): `PANCAKE_POS_SHOP_API_KEY`, `PANCAKE_POS_SHOP_ID`; tuỳ chọn `CATALOG_SOURCE` (chỉ đặt `snapshot` khi cần đường thoát).

## Điểm chặn production (không chặn plan/đợt 1)
A1, A3, A5, A6, A12, Q2/Q3 chốt trước khi slug lên live, A8, PR #1 vào `main`.
