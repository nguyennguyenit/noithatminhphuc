# Keyword map: URL, intent, truy vấn

Bản đồ này gán cho mỗi URL indexable một intent và một truy vấn chính, để hai URL không nhắm cùng một truy vấn. Nó dùng khi viết lại 20 bài blog, khi đặt title, H1, description, và khi chọn link nội bộ.

- Cập nhật: 2026-12-07.
- Chưa có số liệu volume hay thứ hạng. Search Console mới kết nối, chưa có baseline. Vì vậy truy vấn trong bảng được chọn theo intent của trang và lý do ghi kèm, không theo volume. Khi có dữ liệu query × landing page của Search Console, đối chiếu lại bảng (mục cuối).
- Title, H1 các trang (không phải bài) lấy từ `src/lib/seo/titles.ts`, trừ chính sách và `/lien-he/`. `tests/seo-titles.test.mjs` và `tests/dist/dist-titles.test.mjs` ghim chúng. BaseLayout thêm " | Nội Thất Minh Phúc" vào cuối title.
- Sự thật kinh doanh dùng ở đây (giá xưởng, cố định; giao toàn quốc; không showroom; "ngoài trời" là bàn ghế xếp; gỗ, sofa làm theo mẫu khách gửi; nhôm đúc, giả mây không xác nhận có làm) do chủ shop xác nhận. Câu chính sách trên site vẫn chỉ lấy từ `src/data/shop-policy.json`.

## Định vị ba trang chính

| URL | Vai trò | Người tìm đang muốn |
| :-- | :-- | :-- |
| `/` | Thương hiệu, nhà cung cấp bàn ghế cafe giá xưởng | Tìm chỗ mua, xem shop có đáng tin không, liên hệ |
| `/san-pham/` | Xem mẫu và chọn mua: mọi mẫu, có giá từng mẫu, lọc theo loại | Xem mẫu cụ thể và giá |
| `/blog/` | Tư vấn: chọn, bố trí, chi phí, bảo quản | Học cách chọn trước khi mua |

Không trang catalog nào dùng cụm "giá rẻ". "Giá rẻ" là so sánh không kiểm được (xe quầy giá vài triệu, ghế xếp không phải mẫu ghế rẻ nhất). Truy vấn "bàn ghế cafe giá rẻ" giao cho bài `ban-ghe-cafe-gia-re` (bảng giá thị trường), còn trang catalog chỉ nói điều catalog cho thấy: giá từng mẫu, "giá từ X đ".

## Trang indexable

H1 ghi "= title" khi H1 trùng phần title trước thương hiệu.

| URL | Intent | Title (trước " \| Nội Thất Minh Phúc") / H1 | Truy vấn chính | Truy vấn phụ | Sản phẩm, danh mục liên quan | CTA | Link nội bộ nên có |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| `/` | Thương hiệu, commercial (tìm nhà cung cấp) | Bàn ghế cafe giá xưởng cho quán / = title | bàn ghế cafe; bàn ghế cafe giá xưởng | nội thất minh phúc; xưởng bàn ghế cafe; nhà cung cấp bàn ghế quán cafe; bàn ghế quán cafe | 4 danh mục, mẫu nổi bật | Xem mẫu bàn ghế (`/san-pham/`); Nhận báo giá cho quán | `/san-pham/`, 4 danh mục, `/theo-kieu-quan/`, `/lien-he/`, 2 trang chính sách, `/blog/` khi có bài |
| `/san-pham/` | Commercial, transactional (xem mẫu, chọn mua) | Mẫu bàn ghế cafe có giá từng mẫu / = title | mẫu bàn ghế cafe | mẫu bàn ghế quán cafe; giá bàn ghế cafe từng mẫu; mua bàn ghế cafe | Mọi mẫu, 4 danh mục, `/san-pham/ghe-xep/` | Lọc theo loại → trang mẫu → Nhận báo giá | 4 danh mục, `/san-pham/ghe-xep/`, `/theo-kieu-quan/`, bài `ban-ghe-cafe` (cách chọn) |
| `/san-pham/ghe-cafe/` | Commercial | Mẫu ghế cafe cho quán, có giá từng mẫu / = title | ghế cafe | ghế quán cafe; ghế inox quán cafe; ghế lò xo; ghế bắn lưới; ghế bar quán cafe | Các mẫu ghế (`ghe-kim-cuong`, `ghe-cnc`, `ghe-inox-*`, `ghe-lo-xo-*`, `ghe-bar-90cm`, ...) | Nhận báo giá trên mẫu | `/san-pham/ghe-xep/`, `/san-pham/ban-cafe/`, bài `ghe-quay-bar`, `ban-ghe-cafe-sat` |
| `/san-pham/ban-cafe/` | Commercial | Mẫu bàn cafe cho quán, có giá từng mẫu / = title | bàn cafe | bàn quán cafe; bàn trà chanh; bàn cafe CNC | Các mẫu bàn (`ban-tra-chanh`, `ban-cnc`, `ban-cnc-canh-vuong`, `ban-la`, `ban-gia-day`, `ban-da-giac`) | Nhận báo giá trên mẫu | `/san-pham/ghe-cafe/`, bài `kich-thuoc-ban-ghe-cafe`, `ban-ghe-cafe-coc` |
| `/san-pham/xe-quay-cafe/` | Commercial | Mẫu xe quầy cafe, có giá từng mẫu / = title | xe quầy cafe | xe bán cafe; xe quầy cafe mang đi | `xe-quay-cafe` | Nhận báo giá trên mẫu | `/theo-kieu-quan/#mini`, bài `chi-phi-mo-quan-cafe` |
| `/san-pham/phu-kien/` | Commercial | Phụ kiện ghế cafe: lưới ghế, có giá từng mẫu / = title | lưới ghế lò xo | phụ kiện ghế cafe; lưới ghế cafe | `luoi-ghe-lo-xo-cao` | Nhận báo giá trên mẫu | `/san-pham/ghe-cafe/` (ghế lò xo) |
| `/san-pham/ghe-xep/` | Commercial | Ghế xếp cafe cho quán, có giá từng mẫu / = title | ghế xếp cafe | ghế camping quán cafe; ghế xếp quán cafe; ghế gấp quán cafe | `ghe-camping` (nhóm ghế xếp duy nhất trong catalog) | Nhận báo giá trên mẫu | `/san-pham/ghe-cafe/`, bài `ban-ghe-cafe-xep-gon` |
| Trang mẫu `/san-pham/<danh-mục>/<mẫu>/` (29 trang) | Transactional | Tên mẫu / = title (tên mẫu, từ POS) | tên mẫu ("ghế kim cương", "bàn trà chanh") | tên mẫu + "giá", tên mẫu + "quán cafe" | Mẫu cùng danh mục | Nhận báo giá | Danh mục của mẫu, `/san-pham/` |
| `/theo-kieu-quan/` | Informational, điều hướng sang danh mục | Chọn bàn ghế cafe theo kiểu quán / Mỗi kiểu quán, một cách chọn bàn ghế cafe | chọn bàn ghế cafe theo kiểu quán | bàn ghế quán trà sữa; bàn ghế quán cafe nhỏ; bàn ghế quán vỉa hè; bàn ghế quán sân vườn | Danh mục theo từng kiểu quán | Báo giá trọn bộ theo kiểu quán | 4 danh mục; bài `ban-ghe-cafe-via-he`, `ban-ghe-cafe-san-vuon`, `ban-ghe-cafe-coc` khi đã đăng |
| `/lien-he/` | Điều hướng, transactional | Liên hệ & nhận báo giá / Nhận báo giá bàn ghế cho quán | nội thất minh phúc liên hệ | báo giá bàn ghế cafe; địa chỉ xưởng bàn ghế cafe | Không | Gọi, Zalo, form | `/san-pham/`, 2 trang chính sách |
| `/chinh-sach-giao-hang/` | Điều hướng (tra chính sách) | Chính sách giao hàng / = title | nội thất minh phúc giao hàng | giao bàn ghế cafe toàn quốc | Không | Không | `/lien-he/` (footer) |
| `/chinh-sach-bao-hanh/` | Điều hướng (tra chính sách) | Chính sách bảo hành / = title | nội thất minh phúc bảo hành | đổi trả bàn ghế cafe | Không | Không | `/lien-he/` (footer) |
| `/blog/` | Informational, hub tư vấn | Blog tư vấn chọn bàn ghế cafe / = title | tư vấn chọn bàn ghế cafe | kinh nghiệm mở quán cafe; bố trí bàn ghế quán cafe | Không | Đọc bài | Mọi bài đã đăng; `/san-pham/` |
| `/bo-suu-tap/` | Điều hướng (lưới danh mục) | Bộ sưu tập / = title | không gán | không gán | 4 danh mục | Vào danh mục | 4 danh mục |

Ghi chú:
- Description các trang catalog mở đầu bằng tên loại hàng cho quán, rồi số mẫu và "giá từ" lấy từ catalog. Description `/` nói rõ vai trò nhà cung cấp giá xưởng. Description `/san-pham/` nói việc xem mẫu và lọc.
- Description trang chính sách sinh từ dữ liệu: tiêu đề trang, rồi các câu chính sách nguyên văn theo thứ tự trang, lấy đến khi đủ khoảng 160 ký tự (`policyDescription` trong `src/lib/shop-policy/shop-policy.ts`). Câu nào cũng nguyên câu; trang vẫn liệt kê đủ.
- `/cong-trinh/` đang `noindex` khi chưa có công trình. Khi có, gán intent "xem quán thực tế đã dùng bàn ghế", truy vấn thương hiệu.
- `/bo-suu-tap/` đang indexable nhưng trùng nội dung với lưới danh mục của `/` và `/san-pham/`, không có truy vấn riêng. Cần quyết định riêng (để `noindex`, gộp hoặc giữ); việc này ngoài phạm vi bản đồ.

## 20 bài blog

Nguồn: 20 file `draft: false` trên nhánh `content/blog-20-bai-ban-ghe-cafe` và báo cáo audit 20 bài (`plans/reports/261207-1805-audit-20-bai-blog-truoc-khi-viet-lai.md`, mục "Góc phân biệt" từng bài). Cột "Sản phẩm" là `relatedProducts` nên có sau khi viết lại: chỉ mẫu được nêu tên hoặc có ảnh trong bài; bài về hàng shop không có sẵn để `[]` hoặc gắn ghế xếp kèm một câu nói rõ là phối cùng. CTA về shop luôn là "một giá cho mọi đơn", không "báo giá theo số lượng".

| Bài (`/blog/<slug>/`) | Intent | Truy vấn chính | Truy vấn phụ | Sản phẩm, danh mục | CTA | Link nội bộ nên có |
| :-- | :-- | :-- | :-- | :-- | :-- | :-- |
| `ban-ghe-cafe` (pillar) | Informational, tìm hiểu trước khi mua | cách chọn bàn ghế cafe | các loại bàn ghế cafe; bàn ghế cafe loại nào tốt; chọn bàn ghế theo mô hình quán | `ghe-kim-cuong`, `ghe-cnc`, `ghe-inox-cao-vai`, `ban-cnc` (nêu tên ở mục chọn loại) | Xem mẫu có giá → `/san-pham/` | Mục lục sang các bài con; `/san-pham/`, `/theo-kieu-quan/`; bảng giá → `ban-ghe-cafe-gia-re` |
| `ban-ghe-cafe-gia-re` | Commercial investigation (so giá) | bàn ghế cafe giá rẻ | giá bàn ghế cafe; bảng giá bàn ghế cafe; bàn ghế cafe thanh lý; combo bàn ghế cafe theo ngân sách | `ghe-kim-cuong`, `ban-tra-chanh`, `ghe-1-manh`, `ghe-3-manh`, `ghe-la`, `ban-la` | Xem giá từng mẫu → `/san-pham/` | `ban-ghe-cafe`, `ban-ghe-cafe-coc`, `ban-ghe-cafe-via-he`, `chi-phi-mo-quan-cafe` |
| `ban-ghe-cafe-coc` | Commercial investigation | bàn ghế cafe cóc | bàn ghế quán cóc; bộ bàn ghế thấp quán cafe | `ban-tra-chanh`, `ghe-kim-cuong`, `ghe-1-manh`, `ghe-lo-xo-thap`, `ghe-inox-thap-luoi`, `ghe-la` | `/san-pham/ghe-cafe/`, `/san-pham/ban-cafe/` | `ban-ghe-cafe-via-he`, `kich-thuoc-ban-ghe-cafe` (bộ thấp), `ban-ghe-cafe-gia-re` (thanh lý), `cach-bao-quan-ban-ghe-ngoai-troi` |
| `ban-ghe-cafe-via-he` | Commercial investigation | bàn ghế cafe vỉa hè | ghế quán vỉa hè; bàn ghế vỉa hè xếp gọn; lưu ý quy định bày bàn ghế vỉa hè | `ghe-kim-cuong`, `ghe-1-manh`, `ghe-3-manh-ong-vuong`, `ban-tra-chanh`, `ghe-la`, `ban-la`, `ghe-camping`, `ban-cnc-canh-vuong` | `/san-pham/ghe-cafe/` | `/theo-kieu-quan/#via-he`, `ban-ghe-cafe-coc`, `ban-ghe-cafe-xep-gon`, `cach-bo-tri-ban-ghe-quan-cafe` |
| `ban-ghe-cafe-xep-gon` | Commercial investigation | bàn ghế cafe xếp gọn | bàn ghế xếp quán nhỏ; ghế gấp hay ghế xếp chồng | `ghe-camping`, `ghe-kim-cuong`, `ghe-3-manh`, `ghe-3-manh-ong-vuong`, `ghe-ban-luoi`, `ghe-inox-cao-vai` | Xem ghế xếp → `/san-pham/ghe-xep/` | `/san-pham/ghe-xep/`, `ban-ghe-ban-cong`, `ban-ghe-cafe-via-he`, `cach-bao-quan-ban-ghe-ngoai-troi` |
| `chi-phi-mo-quan-cafe` | Informational | chi phí mở quán cafe | vốn mở quán cafe nhỏ; dự toán mở quán cafe | `ghe-kim-cuong`, `ban-tra-chanh`, `xe-quay-cafe`, `ghe-sport` | Xem giá từng mẫu để lập dự toán → `/san-pham/` | `cach-bo-tri-ban-ghe-quan-cafe` (số chỗ), `kinh-nghiem-chon-ban-ghe-quan-cafe`, `ban-ghe-cafe-gia-re`, `/san-pham/xe-quay-cafe/` |
| `ban-ghe-cafe-ngoai-troi` | Commercial investigation (chất liệu) | bàn ghế cafe ngoài trời | chất liệu bàn ghế ngoài trời; bàn ghế chịu mưa nắng | `ghe-camping`, `ghe-ban-luoi`, `ghe-kim-cuong`, `ban-cnc` (nêu tên, ghi rõ là bàn ghế xếp dùng được ngoài trời) | Xem bàn ghế xếp → `/san-pham/ghe-xep/` | `ban-ghe-cafe-san-vuon`, `ban-ghe-nhom-duc`, `ban-ghe-nhua-gia-may`, `cach-bao-quan-ban-ghe-ngoai-troi` |
| `ban-ghe-cafe-san-vuon` | Commercial investigation (bố cục) | bàn ghế cafe sân vườn | bố trí quán cafe sân vườn; bàn ghế sân vườn | `ghe-camping`, `ghe-lo-xo-thap`, `ban-cnc` (nêu tên ở mục sân nhỏ) | Xem bàn ghế xếp → `/san-pham/ghe-xep/` | `/theo-kieu-quan/#san-vuon`, `ban-ghe-cafe-ngoai-troi`, `cach-bo-tri-ban-ghe-quan-cafe` |
| `ban-ghe-ban-cong` | Commercial investigation | bàn ghế ban công | bàn ghế ban công chung cư; bàn ghế ban công nhỏ | `ban-tra-chanh`, `ghe-3-manh`, `ghe-camping` (nêu tên) | `/san-pham/ghe-xep/` | `ban-ghe-cafe-xep-gon`, `ban-ghe-cafe-ngoai-troi` |
| `ban-ghe-nhom-duc` | Informational (shop không làm nhôm đúc) | bàn ghế nhôm đúc | nhôm đúc có bền không; phân biệt nhôm đúc và nhôm ống | `[]` | Không CTA mua nhôm đúc; nếu cần, một câu về bàn ghế xếp sắt, inox → `/san-pham/ghe-xep/` | `ban-ghe-cafe-ngoai-troi`, `cach-bao-quan-ban-ghe-ngoai-troi` |
| `ban-ghe-nhua-gia-may` | Informational (shop không xác nhận có làm) | bàn ghế nhựa giả mây | ghế giả mây có bền ngoài trời; sợi PE giả mây | `[]` | Như bài nhôm đúc | `ban-ghe-cafe-ngoai-troi`, `cach-bao-quan-ban-ghe-ngoai-troi` |
| `ban-ghe-cafe-go` | Commercial (đặt làm theo mẫu khách gửi) | bàn ghế cafe gỗ | bàn ghế gỗ quán cafe; đặt làm bàn ghế gỗ theo mẫu | `[]`, hoặc ghế xếp sắt kèm câu "phối với bàn gỗ" | Gửi mẫu để nhận báo giá làm theo mẫu → `/lien-he/` | `ban-ghe-cafe-vintage`, `kich-thuoc-ban-ghe-cafe`, `cach-bao-quan-ban-ghe-ngoai-troi` |
| `ban-ghe-cafe-sat` | Commercial investigation | bàn ghế cafe sắt | ghế sắt quán cafe; bàn ghế sắt sơn tĩnh điện | `ghe-kim-cuong`, `ghe-cnc`, `ghe-3-manh`, `ban-cnc`, `ban-cnc-canh-vuong` | `/san-pham/ghe-cafe/` | `cach-bao-quan-ban-ghe-ngoai-troi` (gỉ), `ban-ghe-cafe-gia-re`, `ban-ghe-cafe-xep-gon` |
| `ban-ghe-cafe-vintage` | Informational (phong cách) | bàn ghế cafe vintage | setup quán cafe vintage; phối màu quán cafe vintage | `ghe-cnc`, `ghe-la`, `ban-la` kèm câu "phối ghế sắt màu trầm" | `/san-pham/ghe-cafe/` | `ban-ghe-cafe-go`, `ban-ghe-cafe-sat`, `kich-thuoc-ban-ghe-cafe` |
| `sofa-cafe` | Commercial (đặt làm theo mẫu khách gửi) | sofa cafe | sofa quán cafe; kích thước sofa cafe | `[]` | Gửi mẫu để nhận báo giá làm theo mẫu → `/lien-he/` | `kich-thuoc-ban-ghe-cafe`, `ban-ghe-cafe-vintage` |
| `cach-bao-quan-ban-ghe-ngoai-troi` | Informational (hub bảo quản) | cách bảo quản bàn ghế ngoài trời | vệ sinh bàn ghế ngoài trời; chống gỉ bàn ghế sắt | `ghe-cnc`, `ghe-camping` (có ảnh trong bài) | Xem bàn ghế xếp dùng ngoài trời → `/san-pham/ghe-xep/` | `ban-ghe-cafe-ngoai-troi`, `ban-ghe-cafe-sat` |
| `ghe-quay-bar` | Commercial investigation | ghế quầy bar | chiều cao ghế quầy bar; ghế bar quán cafe | `ghe-bar-90cm` (mẫu ghế bar duy nhất) | `/san-pham/ghe-cafe/` | `kich-thuoc-ban-ghe-cafe`, `cach-bo-tri-ban-ghe-quan-cafe` |
| `kich-thuoc-ban-ghe-cafe` | Informational (bảng tra) | kích thước bàn ghế cafe | chiều cao bàn cafe; kích thước bàn cafe 2 người, 4 người | `ghe-kim-cuong`, `ban-cnc`, `ghe-bar-90cm` | `/san-pham/ban-cafe/` | `ghe-quay-bar`, `sofa-cafe`, `cach-bo-tri-ban-ghe-quan-cafe`, `ban-ghe-cafe-coc` |
| `cach-bo-tri-ban-ghe-quan-cafe` | Informational | cách bố trí bàn ghế quán cafe | khoảng cách bàn ghế quán cafe; tính số chỗ ngồi theo diện tích | `ban-tra-chanh`, `ghe-kim-cuong` | Gợi ý mẫu và số lượng theo sơ đồ → `/lien-he/` | `kich-thuoc-ban-ghe-cafe`, `chi-phi-mo-quan-cafe`, `/theo-kieu-quan/` |
| `kinh-nghiem-chon-ban-ghe-quan-cafe` | Commercial investigation (quy trình mua) | kinh nghiệm chọn bàn ghế quán cafe | checklist mua bàn ghế quán cafe; kiểm tra bàn ghế khi nhận hàng | `ghe-kim-cuong`, `ghe-inox-cao-vai`, `ban-cnc` | Xem mẫu → `/san-pham/`; chính sách nhận hàng → `/chinh-sach-giao-hang/` | `ban-ghe-cafe`, `cach-bo-tri-ban-ghe-quan-cafe`, `chi-phi-mo-quan-cafe` |

Field `intent` trong frontmatter: hai bài `ban-ghe-nhom-duc`, `ban-ghe-nhua-gia-may` đang `commercial` nhưng shop không bán hai loại này, nên đổi thành `informational`. Các bài còn lại giữ như bảng.

## Cặp chồng lấn và cách phân biệt

| Cặp | Chồng ở đâu | Cách phân biệt |
| :-- | :-- | :-- |
| `/` ↔ `/san-pham/` ↔ bài `ban-ghe-cafe` | Cùng cụm "bàn ghế cafe". Trước đây `/` và `/san-pham/` cùng title, H1 "Bàn ghế cafe giá rẻ, đẹp cho quán"; bài pillar có title "Bàn ghế cafe: Phân loại, kích thước, bảng giá 2026" | `/` giữ truy vấn đầu "bàn ghế cafe" và vai trò nhà cung cấp giá xưởng. `/san-pham/` nhắm "mẫu bàn ghế cafe": xem mẫu, giá từng mẫu, lọc. Bài pillar nhắm "cách chọn bàn ghế cafe": title, seoTitle mở đầu bằng "Cách chọn bàn ghế cafe ...", bỏ "bảng giá" khỏi title (để cho `ban-ghe-cafe-gia-re`), không lặp title hay H1 của hai trang kia. Pillar link sang `/san-pham/` một lần, anchor "xem mẫu có giá". |
| `/san-pham/` ↔ `ban-ghe-cafe-gia-re` | "giá", "giá rẻ" | Trang catalog không dùng "giá rẻ", chỉ nói giá từng mẫu của shop. Bài giữ "bàn ghế cafe giá rẻ" và bảng giá thị trường, ghi rõ "tham khảo, 12/2026". |
| `/san-pham/ghe-xep/` ↔ `ban-ghe-cafe-xep-gon` | "ghế xếp" / "xếp gọn" | Trang nhắm "ghế xếp cafe" (mẫu và giá). Bài nhắm "bàn ghế cafe xếp gọn" (chọn bộ bàn + ghế xếp theo mô hình quán, chỗ cất). Bài link về trang bằng anchor "ghế xếp cafe". |
| `ban-ghe-cafe` ↔ `kinh-nghiem-chon-ban-ghe-quan-cafe` | Cùng ý "chọn bàn ghế" | Pillar: chọn loại nào cho mô hình quán nào. Kinh nghiệm: các bước mua, câu hỏi cho nhà cung cấp, checklist kiểm hàng. Hai bài link nhau một lần. |
| `/theo-kieu-quan/` ↔ `ban-ghe-cafe-via-he`, `ban-ghe-cafe-san-vuon`, `ban-ghe-cafe-coc` | Cùng kiểu quán | Trang: gợi ý ngắn mỗi kiểu quán và link danh mục, truy vấn "chọn bàn ghế cafe theo kiểu quán". Bài: chiều sâu của một kiểu quán (quy định, bố cục, combo vốn). Trang link sang bài khi bài đã đăng; bài link về anchor `#via-he`, `#san-vuon`. |
| `ban-ghe-cafe-coc` ↔ `ban-ghe-cafe-via-he` ↔ `ban-ghe-cafe-gia-re` | Thanh lý, bảng giá, ghế thấp | Phần thanh lý và bảng giá gom về `gia-re`. `coc` giữ tệp khách, kích thước bộ thấp, combo theo vốn. `via-he` giữ quy định, dọn bày, chống mất đồ. |
| `ban-ghe-cafe-ngoai-troi` ↔ `san-vuon` ↔ `nhom-duc` ↔ `nhua-gia-may` ↔ `ban-cong` ↔ `cach-bao-quan` | Chất liệu ngoài trời, bảo quản | `ngoai-troi`: so chất liệu theo khí hậu và chi phí theo năm. `san-vuon`: cảnh quan, nền sân, bố cục. `nhom-duc`, `nhua-gia-may`: kiến thức nhận biết một chất liệu, không CTA mua. `ban-cong`: kích thước theo chiều sâu ban công, an toàn chung cư. `cach-bao-quan`: lịch bảo quản theo chất liệu. Phần trùng rút còn 1–2 câu kèm link. |
| `kich-thuoc-ban-ghe-cafe` ↔ `ghe-quay-bar` ↔ `cach-bo-tri-ban-ghe-quan-cafe` ↔ `sofa-cafe` | Số đo bàn, ghế bar, lối đi, sofa | `kich-thuoc` là bảng tra; mục ghế bar, sofa, lối đi rút còn 1–2 câu và link sang bài chuyên. Dùng chung một bộ số (mục (d) của báo cáo audit). |
| `ban-ghe-cafe-go` ↔ `ban-ghe-cafe-vintage` ↔ `sofa-cafe` | Gỗ, phong cách, đồ bọc | `go`: chọn loại gỗ và chuẩn bị khi đặt làm theo mẫu. `vintage`: phong cách, màu, ánh sáng. `sofa`: đặt làm sofa theo mẫu. Không bài nào nói shop có sẵn gỗ hay sofa. |
| `chi-phi-mo-quan-cafe` ↔ `kinh-nghiem-chon-ban-ghe-quan-cafe` | Ngân sách | `chi-phi` lo tổng vốn mở quán; `kinh-nghiem` chỉ một câu ngân sách bàn ghế kèm link. Dùng một khoảng tổng vốn chung. |
| `/san-pham/ghe-cafe/` và trang mẫu `ghe-bar-90cm` ↔ `ghe-quay-bar` | "ghế bar" | Trang mẫu: mẫu và giá. Bài: chọn chiều cao theo quầy. Bài link trang mẫu bằng tên mẫu. |
| `/bo-suu-tap/` ↔ `/san-pham/` | Lưới danh mục | Chưa phân biệt được; xem ghi chú ở mục Trang indexable. |

## Quy tắc khi viết lại và đăng bài

1. Title, seoTitle của bài không trùng, và không mở đầu y hệt, title hay H1 của trang nào ở bảng trên.
2. Mỗi bài nhắm đúng truy vấn chính của nó. Truy vấn chính của bài khác chỉ xuất hiện trong link sang bài đó.
3. Link về catalog trỏ đúng danh mục ở cột "Sản phẩm, danh mục"; anchor nói đúng hàng có sẵn ("ghế xếp cafe", "bàn trà chanh"), không "xem mẫu bàn ghế nhôm đúc / giả mây / gỗ / sofa".
4. Mỗi bài con link về pillar `ban-ghe-cafe` một lần; pillar link sang mọi bài con.
5. Bài mới ngoài 20 bài này: thêm một dòng vào bảng trước khi viết, kiểm truy vấn chính chưa có chủ.

## Kiểm lại bằng Search Console

Khi đã có baseline Search Console (query × landing page, 28 ngày):

- Truy vấn chứa "bàn ghế cafe" mà có từ hai URL trở lên nhận hiển thị: ghi lại cặp URL và vị trí trung bình, đối chiếu với bảng trên. Nếu URL nhận hiển thị không phải URL được gán, xem lại title, H1 và link nội bộ của hai trang, không đổi ngay URL.
- Truy vấn có hiển thị nhưng chưa có trong bảng: gán cho trang hợp intent nhất, hoặc ghi là chủ đề bài mới.
- Không dùng bảng này để cam kết thứ hạng hay lượt click.
