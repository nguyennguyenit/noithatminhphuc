# Audit 20 bài blog trước khi viết lại

- Ngày: 2026-12-07. Nhánh `content/blog-20-bai-ban-ghe-cafe` (chưa push).
- Phạm vi: 20 file trong `src/content/blog/` có `draft: false` (đã xác nhận bằng `grep -L "draft: true"`).
- Cách làm: chỉ đọc, không sửa bài, không build, không chạy test. Mỗi bài đã được đọc toàn bộ. Link nội bộ, ảnh, `relatedProducts`, độ dài title và description được kiểm bằng script trên `src/data/catalog-snapshot.json`, `public/images/blog/` và `public/_redirects`. Các trích dẫn chặn chính đã được đối chiếu lại số dòng.
- Chuẩn để chấm: sự thật kinh doanh chủ shop đã xác nhận (đưa trong yêu cầu audit) và các ý đã thống nhất trong issue #66.

## (a) Kết luận

Chưa nên giữ bài nào ở trạng thái `draft: false` khi chưa sửa. Có 10 bài ở mức chặn, 10 bài ở mức nên sửa, không bài nào đạt mức ổn. Phần kiến thức nhìn chung dùng được: có Tóm tắt nhanh, FAQ tự đứng được, phép tính đúng. Lỗi nằm ở ba chỗ: phần nói thay shop, cách gắn bài với catalog, và nguồn.

Phần cơ khí đã đạt, người viết lại không cần làm thêm:
- Toàn bộ link nội bộ trỏ tới trang có thật và có `/` ở cuối.
- 20/20 bài có dòng 301 trong `_redirects`.
- Mọi ảnh có file trong `public/images/blog/`, có `width`, `height` và `alt`. Không có ảnh AI: ảnh là ảnh sản phẩm lấy từ POS của shop hoặc ảnh stock CC0/PDM, theo `plans/261206-1747-seo-20-bai-viet-ban-ghe-cafe/images/image-manifest.json`.
- Mọi slug trong `relatedProducts` có trong catalog.
- Không còn "Đông Anh", "Liên Hà", "Phú Xuyên", "Thủ Đức" hay "showroom" trong bài.

### Lỗi lặp lại ở nhiều bài

1. **Dòng bảo hành chờ chốt (17/20 bài).** Câu "Hàng lỗi do sản xuất được đổi và sửa chữa theo [chính sách bảo hành]" là giọng shop. Nó vừa chạm vào điểm chưa chốt (bảo hành), vừa sai với chính sách đã chốt: chính sách thật là "lỗi do Minh Phúc hoặc không giống mô tả thì đổi trả miễn phí", không giới hạn ở lỗi sản xuất. Riêng bài nhôm đúc L226 còn đặt dòng này trong FAQ.
2. **Giá thay đổi theo số lượng (15/20 bài).** Có ba dạng:
   - Câu thị trường đặt sát CTA của shop: "số lượng đặt", "mua số lượng lớn thường được chiết khấu" (ban-ghe-cafe L161, gia-re L169), "đặt sỉ" (ban-ghe-cafe L174), "hỏi giá theo lô" (ban-cong L152).
   - Câu nói thẳng bằng giọng shop: "báo giá theo số lượng", "báo giá theo combo thay vì mua lẻ", "báo giá theo lô" (kinh-nghiem L87, xep-gon L182, go L154, ngoai-troi L210, sat L203, vintage L191).
   - Hai dạng trên trái với chính sách "một giá cho mọi đơn, không giá sỉ, không chiết khấu".
3. **Shop được gắn với hàng shop không có sẵn hoặc không làm (9 bài).** Dạng lỗi:
   - Anchor "[xem mẫu bàn ghế nhôm đúc / giả mây / sofa / gỗ](/san-pham/)".
   - Heading "Nội Thất Minh Phúc — bàn ghế nhôm đúc" và các heading tương tự.
   - "cung cấp bàn ghế ... ngoài trời (gồm các dòng gỗ / gồm các mẫu sofa)".
   - FAQ "Mua bàn ghế nhôm đúc ở đâu? → Nội Thất Minh Phúc ...".
   - Bài vi phạm: nhom-duc, nhua-gia-may, go, sofa, ngoai-troi, san-vuon, ban-cong, vintage, cach-bao-quan. Ngoài ra ban-ghe-cafe L112 có "[Bộ mini](/san-pham/) ... ghế nhựa giả mây".
4. **Dùng "ngoài trời" mà không nói rõ.** Mục Minh Phúc của mọi bài đều viết "cung cấp bàn ghế ... trong nhà, ngoài trời", nhưng không nói "ngoài trời" của shop chỉ là bàn ghế xếp. Đặt sau một bài đang khuyên dùng nhôm đúc, giả mây hay textilene thì người đọc sẽ hiểu sai.
5. **Khối chính sách bị chèn nhầm vào danh sách kiến thức (2 bài, lỗi ghép template).**
   - gia-re L184–188: khối nằm trong mục "Dấu hiệu nhận biết bàn ghế cafe giá rẻ kém chất lượng", nên đọc ra thành "giá xưởng, cố định" là một dấu hiệu của hàng kém.
   - ban-cong L128–132: khối nằm trong mục "Lưu ý riêng cho ban công chung cư tầng cao".
6. **`relatedProducts` lệch với thân bài.** Khối này hiển thị với tiêu đề "Trong bài viết — Mẫu được nhắc đến" (`src/pages/blog/[slug].astro:97`). Thực tế gần như không bài nào nhắc tên mẫu trong thân bài. Các lỗi nặng:
   - nhom-duc gắn ghe-cnc, ban-cnc, tức đồ sắt CNC hiện dưới bài nhôm đúc.
   - sofa gắn ghe-ban-nem, một ghế xếp giá 150k.
   - go gắn ghe-cnc, ghe-bar-90cm.
   - Ngược lại, ảnh POS trong bài lại thiếu mẫu tương ứng, ví dụ ảnh ghế lá và bàn lá ở gia-re và via-he.
7. **Nguồn.** `sources` của cả 20 bài là trang danh mục hoặc trang bán hàng của shop khác. Ngoại lệ duy nhất là kaercher.com ở bài bảo quản, cũng là trang của hãng bán máy. Trong thân bài có nhiều nguồn yếu: "theo một số nhà cung cấp", "theo niêm yết của một kho thanh lý", "theo gợi ý của một đơn vị nội thất", "giáo trình thiết kế nhà hàng" không ghi tên. Không bài nào có link nguồn hiển thị.
8. **Số liệu lệch nhau giữa các bài.** Bảng bộ số cần thống nhất nằm ở mục (d).
9. **Câu "Chúng tôi vận chuyển hàng toàn quốc." lặp 2–4 lần mỗi bài** (do template). Không bài nào nhắc Facebook chính thức.
10. **Ảnh stock gỗ, sofa, nhôm, giả mây được dùng làm ảnh đại diện (`image`)** của chính bài nói về loại hàng đó, cộng thêm mục "Nội Thất Minh Phúc — ..." ngay trong bài. Ghép lại, người đọc dễ hiểu ảnh là hàng của shop. Không ảnh nào có chú thích "Ảnh minh họa".

## (b) Bảng tổng

"Lỗi giọng shop" đếm câu nói thay shop sai hoặc chưa chốt, cộng câu thị trường đặt sát CTA dễ bị hiểu là chính sách shop. Dòng bảo hành chờ chốt có tính vào số này.

| # | Slug | Intent | Mức độ | Lỗi giọng shop | Chồng lấn chính với |
|---|---|---|---|---|---|
| 1 | ban-ghe-cafe | commercial (hub) | nên sửa | 5 | `/`, `/san-pham/` (cùng cụm "bàn ghế cafe"), gia-re (bảng giá) |
| 2 | ban-ghe-cafe-gia-re | commercial | **chặn** | 8 | `/san-pham/` ("Bàn ghế cafe giá rẻ, đẹp cho quán"), ban-ghe-cafe §5, coc/via-he (thanh lý) |
| 3 | ban-ghe-cafe-coc | commercial | nên sửa | 3 | via-he, kich-thuoc §5, gia-re |
| 4 | ban-ghe-cafe-via-he | commercial | nên sửa | 1 | coc, `/theo-kieu-quan/` (vỉa hè), xep-gon §5.1 |
| 5 | ban-ghe-cafe-xep-gon | commercial | **chặn** | 3 | `/san-pham/ghe-xep/`, nháp ghe-xep-chong-hay-ghe-gap, nháp bao-quan-ve-sinh-ghe-xep |
| 6 | chi-phi-mo-quan-cafe | informational | nên sửa | 2 | kinh-nghiem (bước 3), nháp so-cho-ngoi |
| 7 | ban-ghe-cafe-ngoai-troi | commercial | **chặn** | 5 | san-vuon, nhom-duc, gia-may, cach-bao-quan, xep-gon (FAQ) |
| 8 | ban-ghe-cafe-san-vuon | commercial | nên sửa | 5 | ngoai-troi, cach-bo-tri, `/theo-kieu-quan/` (sân vườn) |
| 9 | ban-ghe-ban-cong | commercial | **chặn** | 5 | xep-gon §5.3, gia-may, nhom-duc |
| 10 | ban-ghe-nhom-duc | commercial | **chặn** | 8 | ngoai-troi §2.1, cach-bao-quan §5 |
| 11 | ban-ghe-nhua-gia-may | commercial | **chặn** | 7 | ngoai-troi §2.2, cach-bao-quan §4, vintage |
| 12 | ban-ghe-cafe-go | commercial | **chặn** | 9 | vintage, kich-thuoc, sofa, sat (ví dụ TCO trùng số) |
| 13 | ban-ghe-cafe-sat | commercial | nên sửa | 7 | nháp chat-lieu-ghe-cafe, son-tinh-dien, xu-ly-ghe-sat |
| 14 | ban-ghe-cafe-vintage | commercial/info | nên sửa | 6 | ban-ghe-cafe §3.6, go, sat, kich-thuoc |
| 15 | sofa-cafe | commercial | **chặn** | 8 | kich-thuoc §5, §7; nháp ma-ve-sinh-vai-boc |
| 16 | cach-bao-quan-ban-ghe-ngoai-troi | informational | nên sửa | 3 | nháp xu-ly-ghe-sat, bao-quan-ve-sinh-ghe-xep, ma-ve-sinh-vai-boc |
| 17 | ghe-quay-bar | commercial | **chặn** (số đo sai) | 3 | kich-thuoc §6 |
| 18 | kich-thuoc-ban-ghe-cafe | informational | nên sửa | 1 | ghe-quay-bar, cach-bo-tri, coc, sofa |
| 19 | cach-bo-tri-ban-ghe-quan-cafe | informational | nên sửa | 2 | nháp so-cho-ngoi-quan-cafe-theo-dien-tich (gần trùng toàn bộ §1–3), kich-thuoc §9 |
| 20 | kinh-nghiem-chon-ban-ghe-quan-cafe | commercial | **chặn** | 4 | cach-bo-tri, chi-phi, nháp chat-lieu-ghe-cafe |

Độ dài để tham khảo (không phải lỗi chặn): title đầy đủ kèm " | Nội Thất Minh Phúc" dài 69–79 ký tự, description dài 141–158 ký tự. Bài nào cũng có Tóm tắt nhanh và 5–6 câu FAQ viết trong thân bài.

## (c) Chi tiết từng bài

Ký hiệu: "Lxx" là số dòng trong `src/content/blog/<slug>.md`. Câu bảo hành chờ chốt chỉ nêu số dòng.

### 1. ban-ghe-cafe

- **Intent, từ khóa:** bài hub cho "bàn ghế cafe". Trùng cụm từ khóa với `/` và `/san-pham/` (cả hai trang có title "Bàn ghế cafe giá rẻ, đẹp cho quán").
- **Góc phân biệt:** giữ vai trò "hướng dẫn chọn theo mô hình quán, có mục lục link sang bài con". `/san-pham/` lo phần xem mẫu và mua. Rút bảng giá §5 còn bảng tóm tắt và link sang gia-re.
- **Giọng shop:**
  - L112: "[Bộ mini](/san-pham/) gồm bàn tròn D60 ... kèm 2 ghế nhựa giả mây hay sắt mặt gỗ" → link catalog gắn với giả mây. Bỏ link hoặc đổi thành "bộ bàn ghế xếp".
  - L161: "Mua số lượng lớn thường được chiết khấu, nên gửi số bộ cụ thể để nhận báo giá sát thực tế." → bỏ.
  - L174: "trước khi đặt sỉ" → đổi thành "trước khi đặt số lượng".
  - L221: bảo hành, chờ chốt.
  - L226: "nhận báo giá theo số bộ thực tế" → đổi thành "nhận tổng tiền theo số bộ (đơn giá cố định)".
  - L216: thêm ý "ngoài trời là bàn ghế xếp dùng được ngoài trời".
- **Claim:**
  - L30 và L42: "Theo ước tính của một số nhà cung cấp ... 40–60% / 30–40%" → nguồn yếu. Bỏ con số hoặc nêu tên nguồn.
  - L202 và FAQ L248: "Theo niêm yết của một kho thanh lý ... 25–35%" → nguồn yếu.
  - L147: ghế nhựa đúc "300.000–460.000đ" lệch với gia-re (100–460k) và xep-gon (400–600k).
  - L52: chữ lặp "tối giản, tối giản".
  - Ví dụ 40 m² (L164–167) tính đúng.
- **relatedProducts:** ghe-kim-cuong, ghe-cnc, ghe-inox-cao-vai, ban-cnc hợp chủ đề nhưng thân bài không nhắc tên. Nên nêu tên mẫu ở §3.1–3.2.
- **AEO:** tốt. FAQ L252 có câu shop đúng sự thật (khách chịu phí ship).
- **Ảnh:** ổn. Ảnh L48 (ghế sport của shop) nằm ngay trên §2.1 "gỗ", nên dời xuống §2.2.

### 2. ban-ghe-cafe-gia-re (chặn)

- **Intent:** "bàn ghế cafe giá rẻ", bảng giá, thanh lý. Trùng nguyên từ khóa với title `/san-pham/`.
- **Góc phân biệt:** blog lo "bảng giá thị trường, cách mua rẻ mà bền, thanh lý". Gom toàn bộ nội dung thanh lý của coc và via-he về bài này.
- **Giọng shop:**
  - L184–188: khối chính sách nằm trong mục "Dấu hiệu ... kém chất lượng" (**chặn**) → chuyển xuống mục Minh Phúc.
  - L185: bảo hành, chờ chốt.
  - L169: "Mua đủ cho cả quán thường được chiết khấu; gửi số bộ cụ thể để xin báo giá gộp." → bỏ.
  - L166–168: "đặt combo số lượng lớn ... thường rẻ hơn mua lẻ" → viết lại thành câu thị trường có chủ ngữ rõ, kèm câu "Minh Phúc một giá cho mọi đơn".
  - L217 (FAQ): "đặt combo số lượng lớn một lần để tối ưu đơn giá" → bỏ.
  - L201 và L48: bỏ "số lượng".
  - L102: "[Xem mẫu giá tốt](/san-pham/)" đặt ngay sau combo có bộ gỗ gấp mini → dời hoặc đổi anchor.
- **Claim:**
  - L30 "theo một số nhà bán", L119 "Theo niêm yết của một kho thanh lý" → nguồn yếu.
  - L35: mức sàn "95.000đ mỗi bàn trà chanh" cao hơn giá bàn trà chanh của shop (88k) → nới mức sàn.
  - L70: chữ lặp "gỗ nguyên khối nguyên khối".
  - Các phép tính combo đúng.
- **relatedProducts:** thêm ghe-la, ban-la (đúng mẫu trong ảnh L54 và ảnh hero).
- **Ảnh:**
  - L54: alt "nan sắt" → ghi đúng "ghế lá, bàn lá".
  - L80: ảnh ghế kim cương của shop đặt ngay dưới combo giá thị trường 330k–1,35 triệu → dễ hiểu là giá shop. Dời ảnh.

### 3. ban-ghe-cafe-coc

- **Intent:** bộ thấp quán cóc: tệp khách, kích thước, combo theo vốn.
- **Góc phân biệt:** giữ "tệp khách + kích thước bộ thấp + combo vốn". §6 thanh lý và §8 bảo quản rút còn 1–2 câu, kèm link sang gia-re và cach-bao-quan.
- **Giọng shop:**
  - L182: bảo hành, chờ chốt.
  - L109: "[xem mẫu bàn ghế quán cóc](/san-pham/) theo từng nhóm chất liệu" đặt sau bảng có đôn gỗ, bộ gỗ gấp → đổi thành "các mẫu ghế, bàn xếp sắt, inox".
  - L213: "gửi báo giá theo số bộ" → ghi rõ đơn giá cố định.
- **Claim:**
  - L30 và L149: "50–80%" không nguồn. L151: "Theo một số tin rao đồ cũ" là nguồn yếu.
  - L118: "35–36 cm để đứng lên không mỏi gối" là claim công thái học không nguồn.
  - L62: "cao lưng 60–87 cm" lệch với xep-gon L112.
  - L53 đã tự ghi rõ là số tự tính, cách làm tốt.
- **relatedProducts:** thêm ghe-lo-xo-thap, ghe-inox-thap-luoi, ghe-la (đều được nhắc trong bài).
- **AEO, ảnh:** ổn.

### 4. ban-ghe-cafe-via-he

- **Intent:** vỉa hè: chịu mưa nắng, dọn bày, quy định.
- **Góc phân biệt:** giữ phần quy định, bố trí, quy trình dọn bày, chống mất đồ. Rút bảng giá và thanh lý, link sang coc và gia-re. Phân biệt với mục vỉa hè của `/theo-kieu-quan/` bằng chiều sâu nội dung.
- **Giọng shop:** L195 bảo hành, chờ chốt.
- **Claim:**
  - title L2 và description L3 hứa "đúng quy định", nhưng phần quy định L125–134 không dẫn văn bản nào, chỉ khuyên hỏi UBND phường/xã → đổi thành "lưu ý quy định", hoặc dẫn văn bản gốc (luật đường bộ hiện hành, quyết định của UBND cấp tỉnh, cần tra số hiệu).
  - L129 không có nguồn.
  - L141 nói chừa lối giữa các cụm, nhưng ví dụ L144 kê liền 3 cụm, không chừa lối.
  - L24 hứa "ba bài kiểm tra" nhưng liệt kê 4.
  - L102 có câu cụt "(giá tham khảo ở một số mẫu phổ thông)".
  - L106 và L120 đưa số đơn lẻ, nguồn yếu.
- **relatedProducts:** thêm ghe-la, ban-la (ảnh L52), ghe-camping, ban-cnc-canh-vuong (bàn 40x60 được nhắc trong bài).
- **Ảnh:** L52 alt "nan sắt" → ghi đúng "ghế lá".

### 5. ban-ghe-cafe-xep-gon (chặn)

- **Intent:** chọn bàn ghế xếp gọn. Trùng với `/san-pham/ghe-xep/` ("Ghế xếp cafe giá rẻ, đẹp cho quán").
- **Góc phân biệt:** "chọn bộ bàn + ghế xếp theo mô hình quán và tính chỗ cất" (§5, §7). §1 (gấp hay xếp chồng) và §8 (bảo quản) rút gọn, link sang 2 bài nháp tương ứng.
- **Giọng shop:**
  - L182: "nên liên hệ xưởng để [nhận báo giá](/lien-he/) theo combo thay vì mua lẻ" (**chặn**: link về shop, ngụ ý có giá combo) → đổi thành "gửi danh sách để nhận báo giá tổng (đơn giá cố định)".
  - L214: bảo hành, chờ chốt.
  - L162: "[xem mẫu bàn ghế xếp gọn](/san-pham/)" đặt sau bảng có bộ mini gỗ, bàn composite → trỏ về `/san-pham/ghe-xep/` hoặc `/san-pham/ghe-cafe/`, kèm anchor trung tính.
- **Claim:**
  - "chịu tải tối thiểu khoảng 120 kg" (L31, L107, L121, FAQ L243) và "chịu tới 150 kg" (L113) không nguồn → dẫn ANSI/BIFMA X5.4 qua nháp tieu-chuan-do-ben-ghe-cafe-bifma-x5-4.
  - "ống 1,0–1,2 mm" (L31, L113) không nguồn.
  - L87 và L101 viết inox "không gỉ" → sửa thành "ít gỉ, tùy mác", link nháp inox 201/304.
  - Giá ghế nhựa 400–600k (L102, L173) lệch với các bài khác.
  - L93 "khung nhôm (camping)" trong khi ghế camping của shop là khung sắt (theo manifest ảnh) → xác nhận.
- **relatedProducts:** thêm ghe-inox-cao-vai (ảnh L109). L210 "Website: noithatminhphuc.com" là thừa.

### 6. chi-phi-mo-quan-cafe

- **Intent:** dự toán vốn mở quán. Chồng lấn thấp.
- **Góc phân biệt:** L83 trỏ "tính số bàn ghế theo diện tích" sang cach-bo-tri. Khi nháp so-cho-ngoi được đăng, trỏ sang nháp đó.
- **Giọng shop:**
  - L220: bảo hành, chờ chốt.
  - L246 (FAQ): "nên lấy báo giá theo số lượng" → đổi thành "báo giá theo số chỗ".
- **Pháp lý: bài không nêu số hiệu văn bản nào, phải đối chiếu văn bản gốc trước khi đăng:**
  - Lương tối thiểu vùng (L97, bảng L99–104): theo trí nhớ khớp Nghị định 293/2025/NĐ-CP, chưa xác minh. Bảng chỉ có lương tháng của vùng I.
  - Bỏ lệ phí môn bài và thuế khoán từ 1/1/2026 (L31, L181–182, FAQ L242): cần dẫn văn bản.
  - "Từ khoảng cuối tháng 4/2026 nâng lên 1 tỷ đồng" (L31, L183): mốc thời gian ghi "khoảng" là không chấp nhận được, phải ghi ngày hiệu lực chính xác.
  - "3 ngày làm việc" (L171) và "15 ngày làm việc" (L175): cần dẫn nghị định.
- **Số liệu mâu thuẫn trong bài:**
  - L97: lương "5–8 triệu", thấp hơn mức tối thiểu vùng I (5,31 triệu).
  - L134: vốn lưu động 3 tháng "30–60 triệu", trong khi tiền thuê 3 tháng đã là 30–45 triệu (L124) và chi cố định 40 triệu/tháng (L148).
  - Cột "Tổng vốn" ở L39–42 thực ra là tiền setup (lệch với L23, L27).
  - L83: 26–28 m² chia định mức 1,1–1,5 m²/khách ra 17–25 chỗ, không phải 20–25.
  - Tổng vốn 150–350 triệu ở bài này lệch với kinh-nghiem (130–320 triệu).
- **relatedProducts:** thêm ghe-sport (ảnh L63).

### 7. ban-ghe-cafe-ngoai-troi (chặn)

- **Intent:** hub về chất liệu chịu mưa nắng.
- **Góc phân biệt:** "chất liệu × khí hậu × chi phí sở hữu theo năm (TCO)". Bỏ FAQ kích thước (L235, trùng kich-thuoc) và FAQ "gấp gọn có bền" (L243, trùng xep-gon). §8 rút còn 1 câu và link.
- **Giọng shop:**
  - L210: "cung cấp ... ngoài trời ... [nhận báo giá](/lien-he/) theo số lượng" (**chặn**) → bỏ "theo số lượng", ghi rõ "bàn ghế xếp sắt, inox dùng được ngoài trời".
  - L216: bảo hành, chờ chốt.
  - L249: "để Nội Thất Minh Phúc tư vấn mẫu phù hợp" → giới hạn rõ trong các mẫu xếp của shop.
  - L180: "[xem mẫu bàn ghế ngoài trời](/san-pham/)" đặt ngay sau bảng giá nhôm đúc, giả mây → trỏ `/san-pham/ghe-xep/` với anchor "bàn ghế xếp".
  - L166: bỏ "số lượng đặt".
- **Claim:**
  - L66 "giòn gãy sau 2–3 năm" và L72 "textilene kháng UV tốt" không nguồn. Hướng tìm nguồn: phép thử ISO 4892-2 / ASTM G154, hoặc tài liệu kỹ thuật của nhà sản xuất vải.
  - L106 viết nhôm đúc "khá nóng" mâu thuẫn san-vuon L173 ("ít hấp nhiệt").
  - L118 cho tuổi thọ nhôm đúc 5–10 năm, lệch nhom-duc (8–15 năm, bảng ghi 10–20 năm).
  - L174 gộp chung "nhựa đúc / nhôm cao cấp 5–8 triệu" → tách 2 dòng.
- **relatedProducts:** các mẫu đều hợp (hàng xếp ngoài trời) nhưng thân bài không nhắc tên. Nêu tên mẫu ở §4.1.
- **Ảnh:** L56 là ảnh ghế camping khung sắt của shop, đặt ngay trước "2.1 Nhôm đúc" → dời xuống mục sắt hoặc §4.1.

### 8. ban-ghe-cafe-san-vuon

- **Intent:** sân vườn: diện tích, phong cách, bố cục.
- **Góc phân biệt:** cảnh quan, nền sân (cỏ, sỏi), phong cách, sân gia đình. §7 (chất liệu) và §9 (giá) rút còn 2–3 câu, link sang ngoai-troi, nhom-duc, gia-may.
- **Giọng shop:**
  - L217: "cung cấp ... ngoài trời, sân vườn" đặt sau các phong cách gỗ, nhôm đúc, giả mây → ghi rõ shop chỉ có bàn ghế xếp. Cũng dòng này có câu bảo hành, chờ chốt.
  - L247: "phong cách mong muốn ... gợi ý cấu hình" → giới hạn trong các mẫu xếp.
  - L203: "[xem mẫu bàn ghế sân vườn](/san-pham/)" đặt sau bảng nhôm đúc từ 35 triệu → đổi anchor.
  - L201: bỏ "số lượng đặt mua".
- **Claim:**
  - L173 "nhôm đúc ... ít hấp nhiệt" sai → bỏ.
  - L151 "Theo quy tắc tham khảo trong thiết kế nhà hàng" không nguồn.
  - L153 cho bộ 2 ghế 2,5–3,5 m², lệch ngoai-troi và cach-bo-tri (2–2,5 m²).
  - L203 "một số nguồn ... 150–300 triệu" lệch chi-phi (sân vườn 300 triệu đến trên 1 tỷ).
  - L33 và L191 ghi nhôm đúc "từ 35 triệu", lệch nhom-duc ("từ 25 triệu").
- **relatedProducts:** ghe-camping, ghe-lo-xo-thap, ban-cnc không có trong thân bài → nêu tên ở mục sân nhỏ hoặc sân gia đình.
- **Ảnh:** 4 ảnh stock, ổn.

### 9. ban-ghe-ban-cong (chặn)

- **Intent:** chọn bàn ghế theo chiều sâu ban công và an toàn chung cư. Góc đã riêng, nên giữ.
- **Góc phân biệt:** cắt bớt mục thanh lý (L167, FAQ L219). Phần ban công ở xep-gon §5.3 nên chỉ link sang bài này.
- **Giọng shop:**
  - L128–132: khối chính sách nằm trong "Lưu ý riêng cho ban công chung cư tầng cao" (**chặn**, lỗi ghép template) → chuyển xuống mục Minh Phúc (L188).
  - L129: bảo hành, chờ chốt.
  - L152: "Mua số lượng lớn thì hỏi giá theo lô" → bỏ.
  - L165: "[so sánh mẫu theo từng mức ngân sách](/san-pham/)" đặt ngay sau bảng có nhôm đúc, sofa 8–17 triệu → đổi anchor.
  - L188 và L190: heading và đoạn "bàn ghế ban công, sân vườn" → ghi rõ là bàn ghế xếp.
- **Claim:**
  - L29 và L124: "kính cường lực phổ biến dày 8 mm" không nguồn.
  - L65 "0,86–1 triệu" và L169 "1/2–2/3 giá mới" là nguồn từ người bán.
- **relatedProducts:** đang gắn ghe-camping, ban-la, ghe-kim-cuong nhưng không nhắc trong bài. Ảnh L53 là bàn trà chanh, ảnh L148 là ghế 3 mảnh → thêm ban-tra-chanh, ghe-3-manh, hoặc nêu tên mẫu trong bài.

### 10. ban-ghe-nhom-duc (chặn)

- **Intent:** kiến thức nhôm đúc. Shop không làm loại này, nên toàn bài phải ở giọng kiến thức.
- **Góc phân biệt:** "nhận biết nhôm đúc chuẩn (so với nhôm ống), checklist, mua thanh lý". §9 (bảo quản) rút thành link.
- **Giọng shop (đều chặn):**
  - L158: "[xem mẫu bàn ghế nhôm đúc](/san-pham/)" → xóa.
  - L188: "## 10. Nội Thất Minh Phúc — bàn ghế nhôm đúc" → đổi, nói rõ shop không làm nhôm đúc, chỉ có bàn ghế xếp sắt, inox.
  - L190: "gửi diện tích, phong cách để được tư vấn ... báo giá" → bỏ.
  - L195: bảo hành, chờ chốt.
  - L200: "Gửi bản vẽ ... [nhận báo giá]" → bỏ.
  - L224–226 (FAQ): "Mua bàn ghế nhôm đúc ở TPHCM, Hà Nội ở đâu?" trả lời "Nội Thất Minh Phúc có xưởng ở TP.HCM và Hà Nội, bán giá xưởng cố định..." → xóa FAQ, hoặc trả lời trung lập bằng tiêu chí chọn nơi bán.
  - L230: "để Nội Thất Minh Phúc tư vấn cấu hình và gửi hàng" → bỏ.
  - L148: bỏ "số lượng đặt".
- **Claim:**
  - L28 và L56: "nhẹ hơn sắt khoảng 65%" chỉ đúng khi so khối lượng riêng (2,7 so với 7,87 g/cm³) → viết lại cho đúng ý.
  - Tuổi thọ tự mâu thuẫn: L83 ghi 10–20 năm, L28, L62, L218 ghi 8–15 hoặc 10–15 năm.
  - L39 nêu "A380/A413" là hợp kim đúc áp lực, lệch với L37 (đúc cát, khuôn kim loại, mẫu cháy).
  - L30 và L102 "sơn 60–120 micron" → có thể dẫn QUALICOAT (sơn bột trên nhôm, tối thiểu 60 µm).
  - L222: "sơn nung chống UV" là khái quát hóa, vì sơn epoxy kém bền UV.
  - L62 (150–200 kg), L69, L37 không có nguồn.
- **relatedProducts:** ghe-cnc, ban-cnc là đồ sắt → đặt `[]`.
- **Ảnh:** ảnh stock ghế băng kim loại đúc (L97 trông như gang cổ) nằm trong mục phân biệt nhôm đúc → thêm chú thích "ảnh minh họa".

### 11. ban-ghe-nhua-gia-may (chặn)

- **Intent:** kiến thức giả mây. Shop không xác nhận có làm.
- **Góc phân biệt:** chỉ giữ phần phân biệt sợi, khung và checklist. §7 rút thành link.
- **Giọng shop (đều chặn):**
  - L157: "trước khi sản xuất đồng loạt. Bạn có thể [xem mẫu bàn ghế giả mây](/san-pham/)" → xóa.
  - L170: heading "Nội Thất Minh Phúc — bàn ghế nhựa giả mây cho quán và gia đình" → đổi.
  - L172: "Khi cần bàn ghế cafe mây nhựa ..., Minh Phúc tư vấn ... loại sợi, khung và kiểu đan trước khi đặt hàng." → xóa.
  - L178: bảo hành, chờ chốt.
  - L183 và L213: CTA tư vấn giả mây → viết lại thành CTA về bàn ghế xếp.
  - L139: bỏ "số lượng đặt".
- **Claim:**
  - Tuổi thọ 5–10 năm và 2–3 năm (L22, L26) là ước tính không nguồn, lệch nhom-duc (5–8 năm).
  - L54 (HDPE), L56 ("PVC cứng, giòn hơn PE", không đúng với PVC dẻo), L106, L62 (ống 1,2–1,4 mm) không có nguồn.
  - L68: "inox 304 chống gỉ tốt" → dẫn ASTM A240 hoặc link nháp inox.
- **relatedProducts:** `[]` là đúng, giữ nguyên.
- **AEO:** FAQ L195 "Nên chọn khung sắt hay khung nhôm?" không tự đứng được → thêm "ghế nhựa giả mây" vào câu hỏi.

### 12. ban-ghe-cafe-go (chặn)

- **Intent:** chọn gỗ, kích thước, giá. Shop chỉ làm theo mẫu khách gửi, không có sẵn.
- **Góc phân biệt:** "chọn loại gỗ và những gì cần chuẩn bị khi đặt làm bàn ghế gỗ theo mẫu (ảnh, kích thước, loại gỗ, lớp hoàn thiện)". §3 (kích thước) và §7 (bảo quản) rút thành link. Đổi ví dụ TCO 850k/600k vì trùng số với bài sắt.
- **Giọng shop:**
  - L141: "[xem mẫu bàn ghế cafe gỗ](/san-pham/)" → bỏ, catalog không có hàng gỗ.
  - L154: "Nội Thất Minh Phúc bán theo giá xưởng cố định và báo giá theo cấu hình, số lượng thực tế của quán." → sửa thành "đồ gỗ làm theo mẫu khách gửi, báo giá theo mẫu".
  - L158: bỏ "theo đúng số lượng".
  - L190: heading "cung cấp bàn ghế cafe gỗ" → đổi thành "nhận làm bàn ghế gỗ theo mẫu".
  - L192: "ngoài trời (gồm các dòng gỗ)" sai → sửa.
  - L198: bảo hành, chờ chốt.
  - L145 và L219: bỏ "số lượng".
  - L231: "tư vấn loại gỗ ... xem trước các mẫu hiện có tại [danh mục sản phẩm](/san-pham/)" → đổi thành "gửi mẫu để nhận báo giá làm theo mẫu".
- **Claim:**
  - L61 dùng giá niêm yết của shop khác.
  - L69 (3 lớp PU) không có nguồn.
  - L77 "tanin trong sồi hỗ trợ kháng mối mọt" → gợi ý dẫn USDA FPL *Wood Handbook* (chương độ bền tự nhiên).
  - Giá ghế sofa đơn "từ 1,7 triệu" (L30, L152) lệch bài sofa (1–6 triệu).
  - Khoảng giá L30 và L145 rộng quá (1,2–7,5 triệu/bộ).
- **relatedProducts:** ghe-cnc, ghe-bar-90cm không phải đồ gỗ → bỏ, hoặc thêm câu giải thích "ghế xếp sắt phối với bàn gỗ".
- **Ảnh:** ảnh hero là ảnh stock gỗ, đi cùng mục L190–192 thì dễ hiểu là hàng của shop → thêm chú thích "ảnh minh họa". Alt L37 viết "gỗ nguyên khối" nhưng không kiểm được từ ảnh.

### 13. ban-ghe-cafe-sat

- **Intent:** sắt: ưu nhược điểm, cách chọn bền, giá.
- **Góc phân biệt:** checklist mua (thông số, thử tại chỗ) và các nhóm mẫu. Phần vật liệu link sang nháp chat-lieu-ghe-cafe và son-tinh-dien. Phần xử lý gỉ link sang nháp xu-ly-ghe-sat.
- **Giọng shop:**
  - L148: "[xem các mẫu khung sắt](/san-pham/)" đặt sau đoạn Tolix, Thonet, sắt mỹ thuật → nói rõ catalog là ghế, bàn xếp.
  - L170: "không phải báo giá cố định" dễ lẫn với "giá xưởng cố định" của shop → đổi thành "không phải giá của Minh Phúc".
  - L187: "[nhận báo giá] theo số lượng" → bỏ.
  - L203: "tư vấn độ dày khung, chất liệu mặt ngồi, phối màu và báo giá theo số lượng" → bỏ "theo số lượng" và phần tùy biến chưa xác nhận.
  - L208: bảo hành, chờ chốt.
  - L168 và L229: bỏ "số lượng".
- **Claim:**
  - Độ dày ống "1,0–1,2 mm" và "0,8 mm chỉ hợp gia đình" (L30, L88, L96, L116, L225) không có nguồn trung lập → chuyển sang tiêu chí thử bền (ANSI/BIFMA X5.4, EN 16139/EN 1728).
  - "Tối thiểu 120 kg" (L30, L108): dẫn BIFMA qua nháp.
  - L112: "ghế lounge ~40 cm hợp bàn trà 60–65 cm" mâu thuẫn kich-thuoc và sofa (bàn trà 30–45 cm).
  - L104 (thử cào bằng chìa khóa) → có thể dẫn ISO 2409.
  - L237 (gỗ hương) lạc chủ đề.
- **relatedProducts:** hợp. Thêm ban-cnc-canh-vuong (ảnh L90).
- **AEO:** FAQ L227 "Giá bàn ghế cafe là bao nhiêu?" và L235 "Bàn ghế gỗ gì đắt nhất?" lạc intent → thay bằng câu hỏi về sắt.

### 14. ban-ghe-cafe-vintage

- **Intent:** nhận diện phong cách vintage và setup quán.
- **Góc phân biệt:** phong cách, màu, ánh sáng, decor, mua đồ cũ hay đồ mới. Phần kích thước (§5) và giá chuyển thành link sang kich-thuoc và go.
- **Giọng shop:**
  - L95: "[xem mẫu bàn ghế cafe](/san-pham/) đa chất liệu" đặt sau bảng gỗ, mây, sofa → dời hoặc đổi anchor.
  - L178: "[nhận báo giá]" ngay sau ví dụ bộ gỗ thông, ghế bọc da → tách khỏi ví dụ.
  - L191: bỏ "theo số lượng".
  - L196: bảo hành, chờ chốt.
  - L225: "Minh Phúc gợi ý bộ bàn ghế cafe vintage đồng bộ và báo giá" → shop không có bộ vintage gỗ, sửa thành "ghế xếp sắt tông trầm phối với bàn gỗ làm theo mẫu".
  - L176: "đặt riêng ... màu theo bản vẽ" là câu thị trường, cần chủ ngữ rõ.
  - Heading L189 thừa dấu phẩy cuối.
- **Claim:**
  - L109–113: kích thước lấy từ một sản phẩm của shop khác.
  - L114: "vuông 60x70 cm" không phải hình vuông.
  - Mốc niên đại không thống nhất: L29 và L37 ghi 1920–1990, L41 ghi 1920–1980 hoặc 1970–1990.
  - L31 và L126 ("10% diện tích") không có nguồn.
- **relatedProducts:** ghe-cnc, ghe-la, ban-la chấp nhận được nếu thêm câu "phối ghế sắt màu trầm".

### 15. sofa-cafe (chặn)

- **Intent:** sofa cafe. Shop chỉ làm theo mẫu khách gửi.
- **Góc phân biệt:** "đặt làm sofa theo mẫu: cần gửi số đo, loại mút, loại vải". Kích thước chuyển thành link sang kich-thuoc. Phần vệ sinh vải link sang nháp ma-ve-sinh-vai-boc.
- **Giọng shop:**
  - L157: "đặt số lượng lớn một lần để thương lượng giá theo bộ. Bạn có thể [xem mẫu sofa và bàn ghế cafe](/san-pham/)" (**chặn**) → bỏ ý chiết khấu và link.
  - L186: heading "Nội Thất Minh Phúc — sofa và bàn ghế cafe" và L188 "ngoài trời (gồm các mẫu sofa)" → sửa thành "sofa làm theo mẫu khách gửi".
  - L191: CTA báo giá sofa → nói rõ là làm theo mẫu.
  - L193: bảo hành, chờ chốt.
  - L226: "[xem mẫu sofa ...](/san-pham/)" → bỏ.
  - L139 và L151: bỏ "số lượng".
- **Claim:**
  - L58 cho băng 3 chỗ khoảng 180 cm, 4 chỗ khoảng 240 cm, mâu thuẫn kich-thuoc L136 (150–200 cm).
  - "Mút D40" (L26, L32, L91, FAQ L218) không giải thích đơn vị (khối lượng riêng khoảng 40 kg/m³) và không nguồn.
  - L27 và L127 ("1,9×1,9 m") không có nguồn.
- **relatedProducts:** ghe-ban-nem không phải sofa → bỏ.
- **Ảnh:** cả 4 ảnh là ảnh stock sofa, trong đó có ảnh hero. Đi cùng L186–188 thì dễ hiểu là hàng của shop → thêm chú thích "ảnh minh họa".

### 16. cach-bao-quan-ban-ghe-ngoai-troi

- **Intent:** bảo quản theo chất liệu. Đây là hub được 13 bài link về, nên giữ.
- **Góc phân biệt:** lịch bảo quản theo chất liệu và khí hậu Việt Nam (§2, §9, §10). Các bước xử lý gỉ, mã vải, ghế xếp chuyển thành link sang nháp tương ứng.
- **Giọng shop:**
  - L198: "Để được tư vấn chất liệu ... [xem bàn ghế ngoài trời](/san-pham/)" đặt sau đoạn khuyên nhôm đúc, giả mây → đổi thành "bàn ghế xếp dùng ngoài trời". Cùng dòng có câu bảo hành, chờ chốt.
  - L228: "[liên hệ tư vấn chất liệu và báo giá](/lien-he/)" → cùng vấn đề.
- **Claim:**
  - L129: "Chà sạch gỉ bằng ... bàn chải mềm" sai, bàn chải mềm không tẩy được gỉ → dùng bàn chải sợi kim loại hoặc giấy nhám, theo nháp xu-ly (mức làm sạch St 2, ISO 8501-1).
  - Không có nguồn cho: tỉ lệ pha 15 ml/L (L26, L44, L147, quy đổi nhất quán), "phủ dầu 1–2 lần/năm", "nhám 150–180", "giấm 1:9", "sáp ô tô 6 tháng" → cần nguồn nhà sản xuất (dầu gỗ, sơn, vải ngoài trời).
  - Chu kỳ lệch nhau: L101 ghi "mỗi 6 tháng", L111 ghi "vài tháng, tối thiểu 6 tháng".
  - FAQ L208 dùng "Không nên, với bất kỳ chất liệu nào" là tuyệt đối hóa.
- **relatedProducts:** đang `[]`, có thể gắn ghe-cnc, ghe-camping (đúng ảnh trong bài).
- **Ảnh:** L144 (ghế camping lưới) nằm trong mục "đệm vải" → dời ảnh.

### 17. ghe-quay-bar (chặn vì số đo sai)

- **Intent:** chiều cao, loại ghế, giá ghế quầy bar.
- **Góc phân biệt:** bài này giữ trọn chủ đề ghế bar. kich-thuoc §6 rút còn 2 dòng và link về đây.
- **Giọng shop:**
  - L179: bảo hành, chờ chốt.
  - L184 và L214: "gợi ý chiều cao ghế, số lượng và báo giá" → catalog chỉ có `ghe-bar-90cm`, nên nêu đúng mẫu shop có.
  - L113: "[xem mẫu ghế quầy bar](/san-pham/)" đặt sau đoạn ghế xoay, nâng hạ, nhôm, giả mây → trỏ `/san-pham/ghe-cafe/` với anchor trung tính.
- **Claim:**
  - L139: "quầy 85–95 cm ... dùng ghế 60–65 cm hoặc 70–75 cm" là **sai**: quầy 85 cm với ghế 75 cm chỉ chênh 10 cm → bỏ "hoặc 70–75 cm".
  - L43: quầy 110–120 đi với ghế 80–85, chênh tới 40 cm, phá quy tắc 25–30.
  - L63, L72, L75 tự mâu thuẫn: khuyên chừa 35 cm mỗi đầu quầy, nhưng quầy 3 m lại ghi "tối đa 5 ghế" hoặc "4 ghế × 75 cm", không còn chỗ hai đầu. FAQ L202 lặp lại mâu thuẫn này → tính lại theo công thức (dài quầy − 70 cm) ÷ số cm mỗi chỗ.
  - L117: "được lựa chọn nhiều nhất" không có nguồn.
  - Mức giá bình dân "từ 300 nghìn" (L21, L28, L123) cao hơn giá ghế bar của shop (240k).
- **relatedProducts:** cần biết "90cm" là chiều cao mặt ngồi hay tổng chiều cao. Bài đang khuyên ghế không quá 85 cm (L36, L43, L190).
- **Ảnh:** ảnh POS L81 chụp nhiều cỡ chiều cao, alt ghi "nhiều chiều cao", trong khi catalog chỉ có 1 SKU → cần xác nhận.

### 18. kich-thuoc-ban-ghe-cafe

- **Intent:** bảng tra kích thước.
- **Góc phân biệt:** giữ "bảng tra" (chiều cao, mặt bàn, ghế). §6 (ghế bar), §7 (sofa), §9 (lối đi) và phần bộ thấp rút còn 1–2 câu kèm link.
- **Giọng shop:**
  - L199: bảo hành, chờ chốt.
  - Heading L192 thừa dấu phẩy cuối.
- **Claim:**
  - L25: "đối chiếu từ nhiều nhà sản xuất và tài liệu thiết kế", nhưng `sources` không có tài liệu thiết kế nào → thêm Neufert, Panero & Zelnik hoặc ADA 2010 §902, hoặc bỏ cụm "tài liệu thiết kế".
  - L41–42: claim nhân trắc người Việt không có nguồn.
  - L83: "36 m² ... 10 bộ" tương đương 0,9 m²/khách, lệch cach-bo-tri (1,1–1,5).
  - L144 và FAQ L230: quầy 100–110 cm với ghế 70–75 cm, chênh tới 40 cm.
  - L163: "lọt lòng 40–45, phủ bì 40–50" tự mâu thuẫn.
  - Bề rộng mỗi chỗ ngồi quầy (L32, L50, L131: 60–75 cm) và lối sau quầy (L52: 90–100 cm) lệch các bài khác.
- **Link:** L89 và L234 "[xem bàn ghế cafe theo kích thước](/san-pham/)" → `/san-pham/` không lọc được theo kích thước, đổi thành `/san-pham/ban-cafe/` với anchor trung tính.

### 19. cach-bo-tri-ban-ghe-quan-cafe

- **Intent:** sơ đồ, lối đi, cách tính số chỗ.
- **Chồng lấn:** §1–3 (L31–81) gần trùng toàn bộ nháp so-cho-ngoi-quan-cafe-theo-dien-tich, và số liệu hai bài còn lệch nhau:

  | | Bài này | Nháp so-cho-ngoi |
  |---|---|---|
  | Mật độ | 1,1–1,5 m²/khách | 1,0–1,8 m²/khách |
  | Tỉ lệ khu ngồi | 50–70% | 60–70% |
  | Lối phụ | 80–100 cm | tối thiểu 90 cm |

  → Gộp nháp vào bài này, hoặc để nháp lo phần tính sức chứa, còn bài này lo sơ đồ (4 mặt bằng mẫu, phân khu, dán băng keo thử, các lỗi hay gặp).
- **Giọng shop:**
  - L192: bảo hành, chờ chốt.
  - L190 và L222: "tư vấn bàn ghế theo sơ đồ quán" dễ hiểu là dịch vụ thiết kế → đổi thành "gợi ý mẫu và số lượng theo sơ đồ".
- **Claim:**
  - L85 và L28: "giáo trình thiết kế nhà hàng ... 40–50% khách đi cặp" không ghi tên nguồn.
  - L28, L54, L89: "50–60 cm" mỗi chỗ ngồi quầy, lệch ghe-quay-bar (60–70 cm).
  - L35, L181, L202: dùng chữ "lối thoát" (thuật ngữ PCCC) với mức khoảng 90 cm → đổi thành "lối đi", hoặc dẫn QCVN 06:2022/BXD (cần tra điều khoản).
  - L159 ("+20–40% mùa khô"), L52 và L64 không có nguồn.
  - L118: "~100–110 cm" dễ đọc nhầm thành chiều cao quầy → ghi "sâu".
  - Bảng L99–102 tính đúng.
- **relatedProducts, ảnh, AEO:** ổn.

### 20. kinh-nghiem-chon-ban-ghe-quan-cafe (chặn)

- **Intent:** quy trình chọn mua và checklist nhận hàng.
- **Góc phân biệt:** giữ quy trình ra quyết định, checklist kiểm hàng và "câu hỏi nên hỏi nhà cung cấp". Số liệu mặt bằng, chi phí, chất liệu rút còn 1 câu kèm link.
- **Giọng shop:**
  - L87: "Đơn giá thực tế tùy chất liệu, quy cách khung và số lượng; hãy gửi đúng số lượng dự kiến để được báo giá theo lô thay vì xem giá lẻ." (**chặn**) → bỏ ý số lượng và "theo lô".
  - L154–158: quy trình đặt hàng chung (cọc, hạn đổi trả) nằm sát CTA của shop → thêm câu đúng chính sách Minh Phúc:
    - hàng giao lắp sẵn;
    - được kiểm hàng rồi mới nhận;
    - thanh toán khi nhận hàng (COD);
    - chỉ đơn lớn hoặc đơn đặt riêng mới cần cọc;
    - muốn trả hàng lấy lại tiền thì phải phản hồi ngay lúc nhận.
  - L187: "[xem bàn ghế cafe trong nhà và ngoài trời](/san-pham/)" → ghi "ghế xếp dùng được ngoài trời".
  - L189: bảo hành, chờ chốt.
- **Claim:**
  - Tổng vốn 130–320 triệu (L29, L76, L199) lệch chi-phi (150–350 triệu).
  - L84: ghế phổ thông "250.000–1.000.000đ", và L91 coi hàng rẻ là hàng mỏng. Toàn bộ ghế của shop (95–185k), kể cả các mẫu trong `relatedProducts`, rơi dưới mức sàn này → thêm nhóm ghế xếp sắt, inox giá khoảng 100–250k.
  - L80 và FAQ L199: "theo gợi ý của một đơn vị nội thất" là nguồn yếu.
- **AEO:** FAQ L211 "Nhận hàng cần kiểm tra gì?" là chỗ hợp lý để thêm ý "được kiểm hàng rồi mới nhận".

## (d) Brief chung cho người viết lại

**Giọng shop (mọi câu có "Minh Phúc", "chúng tôi", "shop", cả mục giới thiệu và CTA):**

1. **Giá:** chỉ viết "giá xưởng, một giá cho mọi đơn". Không viết chiết khấu, giá sỉ, giá theo lô, combo rẻ hơn mua lẻ, "báo giá theo số lượng". Khi nói báo giá, viết "báo tổng tiền theo số bộ, đơn giá không đổi".
2. **Đổi trả:**
   - Hàng lỗi do Minh Phúc hoặc không giống mô tả thì đổi trả miễn phí.
   - Muốn trả hàng lấy lại tiền thì phải phản hồi ngay lúc nhận hàng; đã nhận rồi thì không trả.
   - Hỏng do khách dùng (rách vải, gãy) thì hỗ trợ sửa có phí; khách trả ship và phí sửa, có thể thương lượng hỗ trợ một phần.
   - Không viết "7 ngày", "1 năm", "bảo hành ..." cho tới khi chủ shop chốt. Tạm thời chỉ link sang `/chinh-sach-bao-hanh/`.
3. **Giao hàng và xem hàng:**
   - Giao toàn quốc, phí ship khách chịu.
   - Hàng lắp sẵn, được kiểm hàng rồi mới nhận, thanh toán khi nhận (COD), chỉ đơn lớn hoặc đơn đặt riêng mới cần cọc.
   - Không có showroom. Muốn xem hàng thì đến xưởng/kho, nhưng gọi trước.
   - Câu "vận chuyển toàn quốc" chỉ viết 1 lần mỗi bài.
4. **Địa chỉ:** dùng nguyên văn hai xưởng "Đường 1A, Vĩnh Lộc B, Bình Chánh, Hồ Chí Minh" và "Đường liên thôn, xã Phượng Dực, Hà Nội", hoặc chỉ link `/lien-he/`. Không dùng `brief.md` cũ của plan, vì file đó còn ghi Liên Hà, Đông Anh.
5. **Phạm vi hàng:**
   - Hàng có sẵn là ghế và bàn xếp sắt, inox, lò xo, camping, ghế bar 90cm, xe quầy, theo đúng 29 mẫu trong catalog.
   - "Ngoài trời" của shop chỉ là bàn ghế xếp dùng được ngoài trời; khi viết phải ghi rõ như vậy.
   - Gỗ và sofa: shop làm theo mẫu khách gửi, không có sẵn, không có giá niêm yết.
   - Nhôm đúc, giả mây: chỉ viết dạng kiến thức. Không đặt heading, CTA, FAQ hay link `/san-pham/` nào ngụ ý shop bán.
6. **Kênh liên hệ:** hotline/Zalo 0799 169 486, email, Facebook https://www.facebook.com/banghecafe.ee/. Không nhắc Zalo OA hay Google Business Profile. Không viết "tư vấn thiết kế", "tư vấn sơ đồ", "lắp đặt".
7. **Mục Minh Phúc:**
   - Đặt một khối duy nhất, dưới heading trung tính "Mua bàn ghế tại Nội Thất Minh Phúc". Không ghép tên loại hàng shop không có vào heading.
   - Không chèn khối này vào danh sách kiến thức.

**Câu thị trường:**

8. Câu thị trường phải có chủ ngữ rõ ("nhiều nơi bán ...", "trên thị trường ..."). Không đặt ngay trước CTA hay link về shop. Bỏ "số lượng đặt" khỏi các câu "giá tùy ...".
9. Giá thị trường viết dạng khoảng, kèm "tham khảo, 12/2026". Mức sàn không được cao hơn giá thật của shop đến mức tự hạ hàng shop (shop: ghế 95–240k, bàn 88–270k).

**Nguồn và số liệu:**

10. Không dùng trang danh mục của đối thủ làm nguồn hiển thị. Claim kỹ thuật phải có nguồn trung lập hỗ trợ trực tiếp. Nguồn gợi ý (người viết cần mở và kiểm điều khoản):
    - độ bền ghế: ANSI/BIFMA X5.4, EN 16139, EN 1728, EN 581 (bàn ghế ngoài trời);
    - sơn: ISO 2409 (bám dính), QUALICOAT (sơn bột trên nhôm);
    - kính: TCVN 7455 (kính phẳng tôi nhiệt);
    - inox: ASTM A240, tài liệu ISSF/BSSA;
    - gỗ: USDA *Wood Handbook*;
    - thử lão hóa UV: ISO 4892-2, ASTM G154;
    - kích thước, lối đi: Neufert, Panero & Zelnik, ADA 2010, QCVN 06:2022/BXD;
    - pháp lý: văn bản gốc có số hiệu.

    Không tìm được nguồn thì viết dạng khoảng và ghi "theo thông số nhà bán" hoặc "ước tính", hoặc bỏ. Không dùng "theo một số nhà cung cấp" hay "giáo trình" không ghi tên.
11. Dùng chung một bộ số cho cả cụm bài:

    | Hạng mục | Số dùng chung |
    |---|---|
    | Bàn, ghế thường | bàn 72–75 cm, ghế 42–46 cm, chênh 27–30 cm |
    | Bộ thấp | bàn 50–55 cm, ghế 30–36 cm |
    | Khoảng cách bàn, lối đi | mép bàn cách nhau 80–100 cm (tối thiểu 60 cm), lối chính 120–150 cm |
    | Ghế bar | mặt ngồi thấp hơn mặt quầy 25–30 cm |

    Các số chưa thống nhất, cần chốt một giá trị rồi dùng ở mọi bài: bề rộng mỗi chỗ ngồi quầy, lối hẹp tối thiểu (90 cm hay 1 m), lối sau quầy, m²/khách, m² mỗi bộ 2 và 4 ghế, tuổi thọ nhôm đúc và giả mây, giá ghế nhựa đúc, tổng vốn quán nhỏ, băng sofa 3–4 chỗ.
12. Không bịa tác giả, chuyên gia, kinh nghiệm xưởng hay số liệu khảo sát.

**Liên kết, sản phẩm, ảnh:**

13. **`relatedProducts`:** chỉ gắn mẫu được nhắc tên trong thân bài hoặc có ảnh trong bài. Bài về hàng shop không có (nhôm đúc, giả mây, sofa, gỗ) thì đặt `[]`, hoặc gắn mẫu ghế xếp kèm một câu nói rõ đó là ghế xếp phối cùng.
14. **Link về catalog:** trỏ đúng danh mục (`/san-pham/ghe-xep/`, `/san-pham/ghe-cafe/`, `/san-pham/ban-cafe/`). Anchor phải mô tả đúng hàng có sẵn.
15. **Ảnh stock** (gỗ, sofa, nhôm, giả mây, quán mẫu) thêm chú thích "Ảnh minh họa". Không đặt ảnh stock cạnh mục Minh Phúc. Ảnh sản phẩm POS phải có alt đúng tên mẫu và nằm ở mục khớp nội dung.

**Cấu trúc bài:**

16. **Tách chồng lấn:** mỗi bài giữ góc đã ghi ở mục (c). Phần trùng với bài khác rút còn 1–2 câu kèm link. Không lặp FAQ của bài khác.
17. **AEO:** giữ Tóm tắt nhanh và FAQ trong thân bài như hiện tại. Mỗi câu hỏi FAQ phải nêu chủ thể (vd "ghế giả mây ..."). Mỗi câu trả lời đọc độc lập vẫn đủ ý.
18. **Title, description:** độ dài chỉ là khuyến nghị. Ưu tiên nói rõ intent, nhất là ở các bài trùng từ khóa với trang catalog.

**Kiểm tra trước khi giao:**

19. Chạy `pnpm build` để content gate kiểm bài. Lưu ý: gate không bắt được câu shop không có số (ví dụ "Đổi trả dễ dàng"), nên người duyệt vẫn phải đọc phần giọng shop.

## (e) Câu hỏi chưa giải quyết

1. **Bảo hành và thời hạn đổi:** `src/data/shop-policy.json` đang ghi "Bảo hành 1 năm." và "Đổi mới trong 7 ngày." (`confirmedAt` 2026-12-03, anh Nguyên). Header site và trang `/chinh-sach-bao-hanh/` đang hiện hai câu này, trong khi yêu cầu audit nói hai điều này chưa chốt. Bên nào đúng? Nếu chưa chốt thì phải sửa JSON, header và trang chính sách, không chỉ sửa bài.
2. **Giá theo màu và số lượng ngoài blog:**
   - Catalog có giá khác nhau theo màu: ghế 3 mảnh đen 155k, xám 160k; bàn giả dày 135k, màu lạ 145k; ghế camping màu sáng 155–160k.
   - Copy của site viết "Giá chính xác theo màu và số lượng" (`src/config/site.ts`, FAQ) và "nhận giá theo số lượng" (`/san-pham/`, các trang danh mục, `/san-pham/ghe-xep/`).
   - Cả hai trái với "đơn giá không đổi theo số lượng hay màu". Cần chủ shop chốt, rồi mở issue riêng.
3. **Chất liệu một số mẫu:**
   - Ghế và bàn CNC là sắt hay nhựa? `src/lib/catalog/model-map.ts` xếp chúng vào subgroup `nhua-duc` và `nhua`, trong khi ảnh và alt ghi sắt.
   - Ghế camping khung sắt (theo manifest ảnh) hay khung nhôm (theo xep-gon L93)?
   - "Ghế bar 90cm": 90 cm là chiều cao mặt ngồi hay tổng chiều cao? Shop có nhiều chiều cao không?
4. **Ảnh sản phẩm POS:** manifest loại 23 ảnh POS vì có logo của nhà bán khác. Vậy 14 ảnh được giữ có chắc là ảnh do shop chụp, có quyền dùng không?
5. **Pháp lý trong chi-phi-mo-quan-cafe:** lương tối thiểu vùng 2026, bỏ lệ phí môn bài và thuế khoán, ngưỡng doanh thu 1 tỷ và ngày hiệu lực chưa được đối chiếu với văn bản gốc.
6. **Nháp so-cho-ngoi-quan-cafe-theo-dien-tich:** gộp vào cach-bo-tri hay giữ làm bài riêng? Cùng câu hỏi với các cặp nháp và bài mới khác: ghe-xep-chong-hay-ghe-gap với xep-gon; chat-lieu-ghe-cafe và son-tinh-dien với sat.
7. **Code và tài liệu ngoài phạm vi blog còn ghi sai:**
   - Chú thích trong `public/_redirects` và `src/lib/catalog/taxonomy.ts` ghi "the shop sells no outdoor furniture".
   - `plans/261206-1747-seo-20-bai-viet-ban-ghe-cafe/brief.md` còn ghi địa chỉ Liên Hà, Đông Anh.
   - Cần sửa để người viết sau không dùng lại.
