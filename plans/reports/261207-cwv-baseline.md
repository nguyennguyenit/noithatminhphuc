# Baseline Core Web Vitals (mobile), trước khi tối ưu ảnh LCP

- Ngày đo: 07/12/2026, 19:29–19:34 (Asia/Saigon), tức 12:29–12:34 UTC.
- Site đo: production `https://www.noithatminhphuc.com` (build `builtAt` 2026-12-06T17:16:03Z theo `/build-info.json`, catalog live, 101 biến thể).
- URL: `/`, `/san-pham/`, `/san-pham/ghe-cafe/` (danh mục), `/san-pham/ghe-cafe/ghe-camping/` (sản phẩm).

## 1. Field data (CrUX): không lấy được

- PageSpeed Insights API công khai (`runPagespeed?strategy=mobile&category=performance`, không key) trả **HTTP 429** cho cả 4 URL lúc 19:28 và lần thử lại lúc ~19:45: *"Quota exceeded for quota metric 'Queries' and limit 'Queries per day'"* (quota dùng chung của khách không có key).
- CrUX API (`chromeuxreport.googleapis.com/v1/records:queryRecord`) không key trả **HTTP 403 PERMISSION_DENIED**.
- Vì vậy chưa có LCP/INP/CLS p75 thật. Site nhỏ, mới, khả năng cao CrUX cũng chưa có đủ mẫu; cần kiểm lại bằng API key hoặc báo cáo "Core Web Vitals" trong Search Console (đã kết nối).

## 2. Lab data: Lighthouse trên production

- Công cụ: Lighthouse 13.6.0 (`pnpm dlx lighthouse@13.6.0`, cùng phiên bản `scripts/lighthouse-seo.sh` dùng), Chrome 158 headless trên macOS, `--only-categories=performance --form-factor=mobile`.
- Cấu hình mặc định mobile: throttling *simulate*, RTT 150 ms, 1 638,4 kbps, CPU x4, màn hình 412×823 @1,75 (Moto G Power).
- 3 lượt mỗi URL, lấy trung vị. Máy đo đang chạy song song việc khác (benchmarkIndex 115–224), nên TBT dao động mạnh giữa các lượt; LCP, FCP, CLS ổn định hơn.

| URL | Điểm | FCP | LCP | TBT | CLS | Speed Index | Phần tử LCP |
|---|---|---|---|---|---|---|---|
| `/` | 98 (55, 98, 98) | 1,79 s | **2,15 s** (3,98 / 2,12 / 2,15) | 0 ms (2 828 / 0 / 0) | 0 | 1,85 s | ảnh hero `main section img.aspect-[4/5]` (Ghế CNC, `content.pancake.vn`, JPEG 1000 px, 52 KiB) |
| `/san-pham/` | 99 (98, 99, 99) | 1,78 s | **1,78 s** (1,93 / 1,76 / 1,78) | 0 ms (14 / 0 / 0) | 0 | 1,78 s | chữ `h1.heading-display` |
| `/san-pham/ghe-cafe/` | 81 (98, 73, 81) | 1,80 s | **1,80 s** (1,83 / 1,76 / 1,80) | 695 ms (0 / 1 385 / 695) | 0 (0 / 0 / 0,0009) | 2,49 s | chữ `h1.heading-display` |
| `/san-pham/ghe-cafe/ghe-camping/` | 85 (85, 87, 56) | 1,88 s | **3,86 s** (4,06 / 3,36 / 3,86) | 220 ms (0 / 220 / 2 705) | 0 | 2,57 s | ảnh chính gallery `div.aspect-square > img` (PNG 600 px, 207 KiB) |

Ghi chú từ Lighthouse:

- `lcp-discovery-insight` ở `/` và trang sản phẩm: ảnh LCP *requestDiscoverable* = true, *eagerlyLoaded* = true, **priorityHinted = false** (chưa có `fetchpriority="high"`).
- `unsized-images`: đạt ở cả 4 URL (mọi `<img>` đều có `width`/`height`); CLS = 0, không cần sửa kích thước.
- Tổng dung lượng tải (`total-byte-weight`): `/` 13 195 KiB (11 ảnh, 12 803 KiB); `/san-pham/` 21 639 KiB (15 ảnh); `/san-pham/ghe-cafe/` 21 858 KiB (16 ảnh); trang sản phẩm 8 178 KiB (8 ảnh, 7 807 KiB). `image-delivery-insight` ước tiết kiệm 8 840 KiB (`/`), 20 763 KiB (`/san-pham/`), 7 367 KiB (sản phẩm).
- Trang sản phẩm: 3 ảnh thumbnail (PNG 1 438–1 859 KiB) được tải ở mức ưu tiên High cùng lúc với ảnh LCP (207 KiB), chiếm băng thông của ảnh LCP. Trang chủ có ảnh danh mục PNG 8 635 KiB (`2-25/2025/4/28/e9babf6c…png`, 2568 px) hiển thị ở ô ~200 px.

Kết luận theo số đo: LCP trang sản phẩm (3,86 s) vượt ngưỡng 2,5 s; trang chủ sát ngưỡng (2,15 s); `/san-pham/` và danh mục đạt (LCP là chữ). Nguyên nhân chính là ảnh POS gốc quá nặng so với ô hiển thị, cộng ảnh LCP chưa được ưu tiên.

## 3. CDN ảnh POS (`content.pancake.vn`): thử thật tham số resize

Thử ngày 07/12/2026 bằng `curl` + `sips` (đo kích thước pixel):

- Query string (`?w=400`, `?width=400`, `?resize=400`, `?size=400x400`, `?format=webp`) và header `Accept: image/avif,image/webp`: trả **đúng ảnh gốc** (224 676 B, JPEG), không resize.
- Đoạn path `s<W>x<H>` chèn **ngay sau đoạn path đầu** (`/2-25/s480x960/2025/3/11/<hash>.jpg`): **có resize**, giữ tỷ lệ, vừa khung W×H, không phóng to, giữ định dạng (JPEG→JPEG, PNG→PNG). Ví dụ ảnh 800×800: `s400x400` → 400×400, 43 703 B; `s1200x1200` → 800×800. PNG 1920×2560 (6,8 MB): `s480x4000` → 480×640, 688 KB. Hoạt động với mọi tiền tố đang có (`2-25`, `2-2511`, `2-2512`, `2-2602`, `2-2607`).
- Các dạng khác (`/400x400/…`, `/w400/…`, `s400x0`, `s0x400`, `s` đặt sau ngày tháng) trả 404/500.
- Không có biến thể WebP/AVIF. `cache-control: max-age=0, private, must-revalidate` cho cả ảnh gốc lẫn ảnh resize (CDN không cho trình duyệt cache lâu; không sửa được từ phía site).

Dung lượng ảnh LCP của 29 trang sản phẩm + hero trang chủ (26 ảnh khác nhau) ở các bề rộng:

| | gốc | s480 | s640 | s800 | s960 |
|---|---|---|---|---|---|
| Tổng | 22 580 KiB | 3 078 KiB | 5 223 KiB | 7 591 KiB | 9 826 KiB |

Ngoại lệ: ảnh nào hẹp hơn bề rộng xin thì CDN trả ảnh ở kích thước gốc nhưng nén lại. JPEG gần như bằng gốc; **PNG nhỏ nặng hơn**: ảnh chính Ghế Camping (PNG 600 px) gốc 207 KiB, `s640`–`s960` 261 KiB (+26 %). Thumbnail của chính trang đó giảm từ 1 436 / 1 436 / 1 857 KiB xuống 198 / 198 / 402 KiB ở `s320`.

## 4. Đã làm theo số đo

- `/` và trang sản phẩm (LCP là ảnh POS): `<link rel="preconnect">` + `dns-prefetch` tới `https://content.pancake.vn`, đặt trước stylesheet font; ảnh LCP có `fetchpriority="high"` + `loading="eager"` (giữ `decoding` mặc định để không trễ lần vẽ).
- `/san-pham/` và danh mục (LCP là chữ h1): không thêm preconnect hay `fetchpriority`.
- Mọi ảnh khác: `loading="lazy"` + `decoding="async"`; giữ `width`/`height` sẵn có.
- `srcset` 320/480/640/800/960w (`s<W>x<2W>`) + `sizes` cho hero, ảnh gallery, thumbnail, thẻ sản phẩm, ô danh mục.
- Test: `tests/dist/dist-lcp-images.test.mjs` (trên build) và `tests/lcp-image-report.test.mjs`, `tests/pos-image.test.mjs`.

## 5. Còn lại

- **Đo lại sau deploy** (cùng lệnh Lighthouse, cùng 4 URL, 3 lượt) và ghi số "sau" vào báo cáo này; khi quota PSI hồi hoặc có API key, lấy thêm CrUX p75 (LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1).
- **WebP/AVIF**: CDN POS không hỗ trợ; muốn có phải tự chuyển và lưu ảnh ở nơi khác (ngoài phạm vi, cần đổi CSP và quy trình ảnh).
- **PNG nhỏ nặng hơn khi resize** (ví dụ Ghế Camping): cách gọn nhất là đổi ảnh gốc trên POS sang JPEG; site không biết bề rộng gốc lúc build nên không loại được ứng viên thừa.
- `srcset` dựa vào đường dẫn resize không có tài liệu của Pancake: nếu họ bỏ, các ứng viên sẽ lỗi (trình duyệt không quay về `src`). Nên kiểm định kỳ, ví dụ khi đo lại CWV.
- `cache-control: private, max-age=0` của CDN POS: không sửa được từ phía site.
