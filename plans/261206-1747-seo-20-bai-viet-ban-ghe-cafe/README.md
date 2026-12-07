# 20 bài SEO cho noithatminhphuc.com — tổng hợp

Trạng thái: **đã viết + audit + rút gọn xong 20/20 bài** (2026-12-06), đã cập nhật chính sách bán hàng thật. Chưa đăng.

## Quy trình đã chạy
1. Chọn 20 từ khóa từ SERP Google VN thực tế (gl=vn), thu top 10–20 URL mỗi từ khóa.
2. 5 agent nghiên cứu đọc 10–13 trang/từ khóa → `research/{slug}.md` (search intent, bảng top 10, dữ kiện có nguồn, content gap) và `outlines/{slug}.md`.
3. Viết bài bằng `agy` model `gemini-4-hydrogen-high` qua `write-article-with-agy.sh` + `writer-prompt-template.txt` (chuẩn SEO + AEO/GEO) → `articles/{slug}.md`. Bản viết theo prompt cũ (không có AEO/GEO) lưu ở `articles-v1/`.
4. Audit 2 lớp: `audit-seo-articles.py` (tự động) + 4 agent biên tập đối chiếu từng số liệu với research theo `audit-checklist.md` → ghi chú ở `audit/{slug}.md`. Điểm biên tập sau sửa: 8,5–9/10 (trước: 6–7,5).
5. Rút gọn 21–28%/bài (tổng 88.733 → 68.458 âm tiết, −23%) bằng 4 agent biên tập; bản trước khi rút gọn lưu ở `articles-v2-audited/`. `verify-trimmed-articles.py` đối chiếu 2 bản: không thêm số liệu mới, không mất bảng/FAQ/internal link/Tóm tắt nhanh, frontmatter giữ nguyên.

## Chính sách bán hàng (đã ghi vào mục thương hiệu của cả 20 bài)
- Giá xưởng, cố định. Đổi trả trong vòng 7 ngày nếu hàng lỗi do sản xuất, sửa chữa trong vòng 1 năm. Giao toàn quốc, phí vận chuyển do khách hàng thanh toán.
- Không có showroom; khách đến xưởng/kho xem hàng trực tiếp, gọi trước để được tiếp đón. Không nêu địa chỉ văn phòng Thủ Đức. `audit-seo-articles.py` cảnh báo nếu bài nhắc showroom, địa chỉ cũ, chiết khấu của Minh Phúc hoặc thời hạn bảo hành khác.

## Ảnh trong bài
- Nguồn: 37 ảnh sản phẩm trong catalog công khai của site (`/catalog-public.json`, ảnh trên content.pancake.vn), bản gốc ở `images/raw/`.
- Giữ 14 ảnh, đã đổi sang webp (tối đa 1200 px) ở `images/blog/`. Loại 23 ảnh: có logo, tên thương hiệu, website hoặc số điện thoại, ảnh quá nhỏ, trùng, hoặc có nhãn giá không cắt gọn được. Bốn ảnh có nhãn giá ở góc đã được cắt bỏ nhãn. Lý do từng ảnh ghi trong `images/image-manifest.json`.
- Ảnh minh họa và concept quán: 28 ảnh CC0 hoặc public domain (dùng thương mại, không bắt buộc ghi nguồn) tìm qua Openverse (api.openverse.org) với 25 từ khóa. Soát 137 ảnh tải về, loại ảnh có logo, biển hiệu tên quán, chữ thương hiệu, nhãn sản phẩm, người là chủ thể chính, tranh vẽ và ảnh cũ. Hai ảnh được cắt bỏ áp phích hoặc đồ có in chữ ở mép. Tác giả, giấy phép và link gốc của từng ảnh ghi trong `images/image-manifest.json` (mục `stock`); danh sách ứng viên ở `images/stock-candidates/candidates.json`.
- Tổng 42 ảnh, 56 lượt chèn; bài nào cũng có 1–4 ảnh, mỗi ảnh có alt mô tả. Bài `ban-ghe-nhua-gia-may` mới có 1 ảnh vì Openverse chặn các lượt tìm "rattan/wicker".
- Ảnh gốc (`images/raw/`, `images/stock-candidates/orig/`, khoảng 110 MB) không đưa vào git (`images/.gitignore`); tải lại được từ link trong manifest.
- Bài dẫn ảnh bằng đường dẫn `/images/blog/<tên>.webp`; khi đăng phải chép `images/blog/` vào `public/images/blog/` của site.

## Chuẩn số liệu thống nhất toàn site
- Bàn cafe 72–75 cm, mặt ghế 42–46 cm, chênh 27–30 cm. Bộ thấp cóc/vỉa hè: bàn 50–55 cm, ghế 30–36 cm.
- Mép bàn cách mép bàn 80–100 cm (tối thiểu 60 cm); lối đi chính 120–150 cm.
- Ghế bar: mặt ngồi thấp hơn mặt quầy 25–30 cm.

## Danh sách bài sau rút gọn (âm tiết = cách đếm theo khoảng trắng)
| Slug | Title | Âm tiết | Mật độ KW | Link nội bộ |
|---|---|---|---|---|
| ban-ghe-cafe (trụ cột) | Bàn ghế cafe: Phân loại, kích thước, bảng giá 2026 | 4029 | 2.16% | 25 |
| ban-ghe-cafe-ngoai-troi | Bàn ghế cafe ngoài trời: chọn chất liệu bền mưa nắng 2026 | 3810 | 1.31% | 11 |
| ban-ghe-cafe-gia-re | Bàn ghế cafe giá rẻ: Bảng giá 2026 và cách mua bền | 3033 | 1.81% | 11 |
| ban-ghe-cafe-san-vuon | Bàn ghế cafe sân vườn: chọn theo không gian và phong cách | 3789 | 1.19% | 11 |
| ban-ghe-nhua-gia-may | Bàn ghế nhựa giả mây: cách chọn hàng bền, giá 2026 | 3439 | 1.74% | 9 |
| ban-ghe-cafe-go | Bàn ghế cafe gỗ: Chọn loại gỗ, kích thước, giá 2026 | 3368 | 1.78% | 10 |
| ban-ghe-cafe-sat | Bàn ghế cafe sắt: Ưu nhược, cách chọn bền, giá 2026 | 3385 | 2.13% | 12 |
| ban-ghe-cafe-vintage | Bàn ghế cafe vintage: Mẫu đẹp, chất liệu, cách setup | 3282 | 1.71% | 10 |
| ban-ghe-cafe-coc | Bàn ghế cafe cóc: Mẫu, kích thước và combo theo vốn | 3218 | 1.49% | 14 |
| ban-ghe-cafe-via-he | Bàn ghế cafe vỉa hè: Chọn mẫu bền, xếp gọn, đúng quy định | 3116 | 1.77% | 12 |
| ban-ghe-ban-cong | Bàn ghế ban công: cách chọn theo diện tích, mẫu & giá 2026 | 3189 | 2.01% | 10 |
| sofa-cafe | Sofa cafe: chọn kiểu, kích thước, chất liệu và giá 2026 | 3265 | 1.78% | 9 |
| ghe-quay-bar | Ghế quầy bar: chiều cao chuẩn, các loại và giá 2026 | 2942 | 2.04% | 9 |
| ban-ghe-nhom-duc | Bàn ghế nhôm đúc ngoài trời: cách chọn, giá 2026 | 3619 | 2.1% | 9 |
| ban-ghe-cafe-xep-gon | Bàn ghế cafe xếp gọn: Phân loại, giá và cách chọn bền | 3567 | 1.4% | 13 |
| kich-thuoc-ban-ghe-cafe | Kích thước bàn ghế cafe chuẩn: bảng tra đầy đủ 2026 | 3340 | 0.75% | 11 |
| cach-bo-tri-ban-ghe-quan-cafe | Cách bố trí bàn ghế quán cafe: số đo chuẩn và sơ đồ mẫu | 3541 | 0.99% | 9 |
| kinh-nghiem-chon-ban-ghe-quan-cafe | Kinh nghiệm chọn bàn ghế quán cafe: checklist 6 bước | 3314 | 0.63% | 8 |
| chi-phi-mo-quan-cafe | Chi phí mở quán cafe 2026: dự toán chi tiết từng hạng mục | 3928 | 0.76% | 8 |
| cach-bao-quan-ban-ghe-ngoai-troi | Cách bảo quản bàn ghế ngoài trời theo từng chất liệu | 3498 | 1.2% | 8 |

## Việc còn lại trước khi đăng
- Chép `images/blog/` vào `public/images/blog/`.
- Đăng cả cụm gần nhau để internal link không gãy.
- Bài `chi-phi-mo-quan-cafe`: đối chiếu thuế hộ kinh doanh và lương tối thiểu vùng 2026 với văn bản gốc ngay trước khi đăng.

## Câu hỏi chưa giải quyết
1. Độ dài: sau rút gọn bài còn ~2.900–4.000 âm tiết (1,2–1,6× "số từ" trong outline, do tiếng Việt đếm theo âm tiết); `audit-seo-articles.py` chỉ còn cảnh báo "số từ" ở ngưỡng 1,2×, các kiểm tra khác đều đạt.
