# Thông số 29 mẫu sản phẩm Nội Thất Minh Phúc: nguồn shop và tham khảo thị trường

Ngày: 2026-12-07. Người làm: researcher. Phạm vi: chỉ nghiên cứu, không sửa code.

## (a) Tóm tắt

- **Danh sách 29 mẫu** lấy bằng chính logic của repo (`parseSnapshot` + `groupCatalog` chạy trên `src/data/catalog-snapshot.json`, snapshot lấy lúc 2026-11-30T23:01Z). Kết quả là 29 mẫu, không có biến thể nào chưa được gom nhóm.
- **Không mẫu nào có thông số kỹ thuật đầy đủ từ nguồn shop.** Snapshot POS chỉ có tên, giá, ảnh và một trường `Kích cỡ` duy nhất. Trường này chỉ có ở **Bàn CNC cạnh vuông** ("Size 40x60 / 50x70 / 50x90", không ghi đơn vị và không ghi đâu là dài, đâu là rộng). POS không có chất liệu, chiều cao, trọng lượng hay tải trọng của mẫu nào.
- **7 mẫu có thông tin màu từ nguồn shop**: lấy từ tên biến thể trong POS hoặc từ nhãn giá in trên ảnh của shop. Đó là Ghế 3 mảnh, Ghế bắn lưới, Ghế Camping, Bàn giả dày, Ghế kim cương, Ghế lá và Ghế 3 mảnh ống vuông (mẫu cuối có thể bị gắn nhầm ảnh, xem phần e).
- **Tham khảo thị trường**: 16 mẫu có mẫu tương đương khớp tên gọi thông dụng. 6 mẫu chỉ có tham khảo khớp theo hình dáng ảnh, độ khớp thấp. 7 mẫu không tìm được nguồn đáng tin: Ghế kim cương, Ghế sắt vải bố, Ghế bar 90cm, Bàn đa giác, Bàn giả dày, Xe quầy cafe và Lưới ghế lò xo cao.
- **Nguồn bị chặn**: Facebook `banghecafe.ee` không đọc được. www, m. và mbasic. đều trả HTTP 400 hoặc trang lỗi, WebFetch chỉ nhận được tiêu đề "Bàn Ghế Cafe", và tìm kiếm cũng không ra bài đăng nào được index. Tôi không đoán nội dung trang. Hai tin Chợ Tốt (ghế CNC, ghế lò xo) đã bị gỡ (HTTP 410), nên số liệu của chúng chỉ còn qua trích đoạn của công cụ tìm kiếm và được ghi là độ tin thấp.
- **Phát hiện phụ, ảnh hưởng trực tiếp tới trang sản phẩm** (chi tiết ở phần e):
  1. Nhóm "Ghế nhựa đúc" gồm 8 mẫu, nhưng ảnh của các mẫu này cho thấy tấm kim loại đục lỗ hoặc vải lưới trên khung ống. Không có dữ liệu shop nào nói đây là nhựa đúc.
  2. 8 ảnh POS mang watermark hoặc hotline của đơn vị khác: Hoaphathcm.vn, Bảo Phát, Lương Sơn, Lan Anh INC, 5giay.vn, QUI PHÚC, Inox Đại Nghĩa.
  3. 4 cặp mẫu dùng chung ảnh, và vài nhãn giá in trên ảnh khác với giá POS.

Quy ước nhãn nguồn dùng trong báo cáo:
- **shop-POS**: `src/data/catalog-snapshot.json`.
- **shop-ảnh `<mã 8 ký tự>`**: ảnh trong POS, URL `https://content.pancake.vn/.../<mã>...`. Chỉ ghi là "shop" khi ảnh có hotline 0799 169 486 của Minh Phúc (trùng `src/config/site.ts`) hoặc có nhãn giá cùng kiểu với các ảnh đó. Phần "quan sát ảnh" chỉ là mô tả hình dáng, không phải thông số.
- **thị trường [Tn]**: nguồn ngoài, liệt kê ở cuối phần c. Đây không phải thông số của Minh Phúc.
- **cần anh xác nhận**: chưa có nguồn.

## (b) Bảng 29 mẫu

Giá lấy từ POS (min–max của các biến thể đang bán). "Thông số shop" chỉ tính số đo, chất liệu và màu đến từ POS hoặc ảnh shop.

| # | Slug | Tên | Nhóm | Giá (đ) | Lựa chọn (POS) | Thông số shop | Tham khảo thị trường |
|---|---|---|---|---|---|---|---|
| 1 | ghe-cnc | Ghế CNC | Ghế / nhựa đúc | 130k–135k | – | Không | Có [T9, T10] |
| 2 | ghe-cnc-lo-oval | Ghế CNC lỗ oval | Ghế / nhựa đúc | 145k | – | Không | Có [T9] (cùng họ CNC) |
| 3 | ghe-la | Ghế lá | Ghế / nhựa đúc | 115k | – | Màu đen (nhãn ảnh) | Có [T11] |
| 4 | ghe-kim-cuong | Ghế kim cương | Ghế / nhựa đúc | 135k | – | Màu vàng (nhãn ảnh) | Không tìm được |
| 5 | ghe-1-manh | Ghế 1 mảnh | Ghế / nhựa đúc | 150k | – | Không | Khớp thấp [T12] |
| 6 | ghe-3-manh | Ghế 3 mảnh | Ghế / nhựa đúc | 155k–160k | Đen 155k, Xám 160k | Màu đen, xám (POS) | Khớp thấp [T12] |
| 7 | ghe-3-manh-ong-vuong | Ghế 3 mảnh ống vuông | Ghế / nhựa đúc | 150k–155k | – | Nhãn ảnh "3 mảnh đen" (có thể nhầm ảnh) | Khớp thấp [T12] |
| 8 | ghe-sport | Ghế Sport | Ghế / nhựa đúc | 185k | – | Không | Có [T14] |
| 9 | ghe-inox-cao-luoi | Ghế inox cao - lưới | Ghế / inox | 108k–130k | – | Không | Có [T1, T4, T6] |
| 10 | ghe-inox-cao-vai | Ghế inox cao - vải | Ghế / inox | 105k–120k | – | Không | Có [T1, T4, T6] |
| 11 | ghe-inox-thap-luoi | Ghế inox thấp - lưới | Ghế / inox | 100k–120k | – | Không | Có [T2, T3] |
| 12 | ghe-inox-lung-thap-vai | Ghế inox lưng thấp - vải | Ghế / inox | 95k–110k | – | Không | Có [T2, T3] |
| 13 | ghe-lo-xo-cao | Ghế lò xo cao | Ghế / lò xo | 115k | – | Không | Có [T7, T8] |
| 14 | ghe-lo-xo-cao-co-tay-tua | Ghế lò xo cao có tay tựa | Ghế / lò xo | 160k | – | Không | Có, yếu [T7] |
| 15 | ghe-lo-xo-thap | Ghế lò xo thấp | Ghế / lò xo | 105k–110k | – | Không | Có, yếu [T8] |
| 16 | ghe-ban-luoi | Ghế bắn lưới | Ghế / bắn lưới, bắn nệm | 140k–150k | Tiêu chuẩn 140k, Màu trắng 140k | Màu trắng (POS + nhãn ảnh) | Khớp thấp [T12] |
| 17 | ghe-ban-luoi-vuong-chu-thap | Ghế bắn lưới vuông chữ thập | Ghế / bắn lưới, bắn nệm | 155k | – | Không | Khớp thấp [T12] |
| 18 | ghe-ban-nem | Ghế bắn nệm | Ghế / bắn lưới, bắn nệm | 150k–165k | – | Không | Có [T15] |
| 19 | ghe-camping | Ghế Camping | Ghế / camping | 155k–175k | Tiêu chuẩn 155k, Màu sáng 155k, Size L 175k | Màu sáng; nhãn ảnh "trắng hồng" | Có [T16] |
| 20 | ghe-sat-vai-bo | Ghế sắt vải bố | Ghế / sắt vải bố | 105k | – | Không | Không tìm được |
| 21 | ghe-bar-90cm | Ghế bar 90cm | Ghế / bar | 240k | – | "90cm" có trong tên, chưa rõ đo phần nào | Không tìm được |
| 22 | ban-tra-chanh | Bàn trà chanh | Bàn / trà chanh | 88k–90k | – | Không | Có [T17] |
| 23 | ban-cnc | Bàn CNC | Bàn / nhựa | 115k | – | Không | Có [T9, T10] |
| 24 | ban-cnc-canh-vuong | Bàn CNC cạnh vuông | Bàn / nhựa | 145k–270k | 40x60 145k, 50x70 190k, 50x90 270k | Kích cỡ mặt (POS, không ghi đơn vị) | Khớp thấp [T9, T10] |
| 25 | ban-la | Bàn lá | Bàn / nhựa | 115k | – | Không | Có [T11] |
| 26 | ban-gia-day | Bàn giả dày | Bàn / nhựa | 135k–145k | Tiêu chuẩn 135k, Màu lạ (cam, xanh, trắng, hồng) 145k | Màu cam, xanh, trắng, hồng (POS) | Không tìm được |
| 27 | ban-da-giac | Bàn đa giác | Bàn / nhựa | 155k | – | Không | Không tìm được |
| 28 | xe-quay-cafe | Xe quầy cafe | Xe quầy | 2.972k–3.450k | – | Không | Không tìm được |
| 29 | luoi-ghe-lo-xo-cao | Lưới ghế lò xo cao | Phụ kiện | 55k | – | Không | Không tìm được |

## (c) Chi tiết từng mẫu

Mọi trường không được nêu trong một mẫu (chất liệu, cao tổng, cao ngồi, rộng, sâu, trọng lượng, tải trọng, xếp chồng/gấp, dùng ngoài trời, màu, kiểu quán, bảo quản) đều là **cần anh xác nhận**. Tôi không ghi lặp lại dòng này ở từng mẫu.

**1. Ghế CNC** (`ghe-cnc`)
- Quan sát shop-ảnh `f3dc4d67` (không có nhãn): ghế màu vàng; lưng và mặt ngồi dạng tấm có khe dài; tay vịn màu gỗ; khung ống có khớp gấp. Đây chưa phải thông số.
- Thị trường [T9] "sắt CNC tay tựa": sắt hộp sơn tĩnh điện, tay ốp gỗ, cao mặt ngồi 30 cm, màu đen/vàng/đỏ/xanh lá. [T10] (tin đã gỡ, độ tin thấp): ghế 45x45x35–60 cm, chịu lực 150 kg.

**2. Ghế CNC lỗ oval** (`ghe-cnc-lo-oval`)
- Shop-ảnh `e9e1482d` (có hotline Minh Phúc): nhãn "G- Cnc lỗ ovan, Ghế: 145k/cái, Bàn: 160k/cái". Ghế đen, tấm đục lỗ oval, tay gỗ, đi cùng bàn bát giác. Nhãn cho biết giá, không cho thông số.
- Thị trường: chỉ có [T9] cùng họ CNC, áp dụng như mẫu 1.

**3. Ghế lá** (`ghe-la`)
- Shop-ảnh `6d9de21c`: nhãn "G-la-2-đen, Ghế: 115k, Bàn: 115k". Như vậy có **màu đen** (shop). Quan sát: lưng và mặt ngồi dạng nan dẹt, khung gấp.
- Thị trường [T11] "ghế xếp sắt la": sắt la (thanh dẹt) sơn tĩnh điện, cao mặt ngồi 30 cm, màu đen/vàng/đỏ/xanh lá.

**4. Ghế kim cương** (`ghe-kim-cuong`)
- Shop-ảnh `1a36aff2`: nhãn "G- Kcuong HL- vàng, 135k/ghế, 115k/bàn". Như vậy có **màu vàng** (shop). Hai ảnh `f5efaab8` và `02a68e62` cho thấy bản màu đen; hai ảnh này không có nhãn, chỉ là quan sát. Quan sát: tấm đục lỗ hình thoi, ghế gấp. Nhãn có token nhà cung cấp "HL".
- Thị trường: không tìm được mẫu cùng tên có thông số.

**5. Ghế 1 mảnh** (`ghe-1-manh`)
- Ảnh duy nhất `aea1ed2b` mang watermark "Hoaphathcm.vn, Hotline 0902.985.956" và mác vải "TD". Ảnh này **không phải của shop** và cũng được dùng cho Ghế bắn lưới. Quan sát: khung đen, vải lưới màu kem, tay gỗ.
- Thị trường: chỉ có [T12] khớp theo hình dáng (sắt hộp sơn tĩnh điện, lưới Textilene, tay ốp gỗ, cao ngồi 30 cm). Không xác nhận được "1 mảnh" là loại nào.

**6. Ghế 3 mảnh** (`ghe-3-manh`)
- Shop-POS: hai màu **Đen** (155k) và **Xám** (160k). Ảnh `fe3ddd45` (ảnh studio, không nhãn) cũng được dùng cho Ghế bắn lưới vuông chữ thập.
- Thị trường: [T12] khớp thấp.

**7. Ghế 3 mảnh ống vuông** (`ghe-3-manh-ong-vuong`)
- Shop-ảnh `e9babf6c`: nhãn "G- 3 mảnh đen, 150k/ghế, 115k/bàn". Nhãn ghi "3 mảnh đen" chứ không ghi "ống vuông", và giá ghi 150k, trong khi POS Ghế 3 mảnh màu đen là 155k. Có thể ảnh bị gắn nhầm mẫu.
- Thị trường: [T12] khớp thấp.

**8. Ghế Sport** (`ghe-sport`)
- Quan sát ảnh `653d7160` (không nhãn): khung đen, lưng và mặt bằng vải đan, tay gỗ.
- Thị trường [T14] "camping sport": kích thước 55 x 50 cm, cao mặt ngồi 35 cm, cao lưng 70 cm; nặng 3,2 kg; khung "hợp kim sắt" sơn tĩnh điện; vải lưới Textilene; màu đen/xanh rêu/xám. Nguồn không ghi tải trọng.

**9. Ghế inox cao - lưới** (`ghe-inox-cao-luoi`)
- Quan sát ảnh `33521961` (studio): khung sáng màu kim loại, lưng lưới đen, ghế gấp.
- Thị trường: inox 201 dày 8 zem có 2 nguồn ([T1], [T4]); ống phi 19 mm, lưới Textilene, tải 120 kg, kích thước 46 x 40, cao ngồi 32, cao lưng 84 cm ([T1]). Cao tổng 86 cm theo [T6] (inox, vải bố chống thấm, đã dừng bán). [T4] bảo hành khung 2 năm, giá 170k.

**10. Ghế inox cao - vải** (`ghe-inox-cao-vai`)
- Shop-ảnh `44c2e694`: nhãn "G- inox lưng cao 120k/ghế". POS ghi 105k–120k, nên nhãn khớp mức cao nhất. Ảnh `c061107b`: khung inox, vải đen.
- Thị trường: như mẫu 9 ([T1], [T4], [T6]).

**11. Ghế inox thấp - lưới** (`ghe-inox-thap-luoi`)
- Shop-ảnh `47cd22dc`: nhãn "G- inox lưng thấp, 110k/ghế, 145k/bàn". Ảnh `54a4b2b4` mang watermark 5giay.vn và có mác treo của hãng khác.
- Thị trường [T2]: khung inox phi 19, lưới Textilene, ghế 40 x 40 x 32/72 cm (nguồn không ghi rõ số nào là cao ngồi). [T3]: inox 201, kích thước mở 540 x 530 x 630–285 mm, xếp 585 x 530 x 135 mm.

**12. Ghế inox lưng thấp - vải** (`ghe-inox-lung-thap-vai`)
- Ảnh `09b5e7c5` mang watermark "LAN ANH INC", không phải ảnh shop.
- Thị trường: như mẫu 11 ([T2], [T3]).

**13. Ghế lò xo cao** (`ghe-lo-xo-cao`)
- Quan sát ảnh `48f88869`: khung trông sáng màu như inox hoặc mạ, lưới đen lưng cao. Khung sắt hay inox **cần anh xác nhận**.
- Thị trường [T7]: khung sắt sơn tĩnh điện, "lưới cước", bảo hành khung 1 năm (cùng trang lại ghi 2 năm), giá 155k; nguồn không có kích thước. [T8] (tin đã gỡ, độ tin thấp): lưới treo lò xo, ống khoảng 1 li, tải 120 kg, lưới textilene, lưng cao R37 x S44 x H83 cm, cao ngồi 32 cm.

**14. Ghế lò xo cao có tay tựa** (`ghe-lo-xo-cao-co-tay-tua`)
- Shop-ảnh `1ddc3451` (có hotline Minh Phúc): nhãn "G- loxo vin, 155k/ghế, 115k/bàn", trong khi POS ghi 160k. Quan sát: khung đen, vải kẻ ô, tay gỗ.
- Thị trường: chỉ có [T7] cho dòng lò xo lưng cao, không có bản có tay tựa.

**15. Ghế lò xo thấp** (`ghe-lo-xo-thap`)
- Quan sát ảnh `310409e3`: khung đen, lưới đen. Ảnh `30f99ce9` (đang gắn cho Bàn trà chanh) có nhãn "G- Lò xo Thấp, Ghế 110k/cái, Bàn 85k/cái", ghế khung xanh lá và nhìn thấy lò xo nối lưới với khung. Đây là quan sát, chưa phải thông số.
- Thị trường [T8] (độ tin thấp): bản lưng thấp cao 73 cm, cao ngồi 32 cm.

**16. Ghế bắn lưới** (`ghe-ban-luoi`)
- Shop-POS: có lựa chọn **Màu trắng**. Shop-ảnh `ecc5dffa` có nhãn "G-bluoi-4-trắng, Ghế: 140k", khớp POS. Quan sát: khung đen, vải trắng ngà, tay gỗ. Ảnh còn lại `aea1ed2b` là ảnh Hoaphathcm (xem mẫu 5).
- Thị trường: [T12] khớp thấp.

**17. Ghế bắn lưới vuông chữ thập** (`ghe-ban-luoi-vuong-chu-thap`)
- Mẫu chỉ có ảnh `fe3ddd45`, dùng chung với Ghế 3 mảnh. Không có dữ liệu riêng.
- Thị trường: [T12] khớp thấp.

**18. Ghế bắn nệm** (`ghe-ban-nem`)
- Ảnh `f01eceee` mang watermark và hotline **Bảo Phát** (0866 510 188, 0899 511 388), không phải ảnh shop. Quan sát: nệm màu nâu bò, tay gỗ, khung đen gấp, đi cùng bàn tròn mặt gỗ.
- Thị trường [T15], là trang của chính đơn vị có watermark: khung sắt sơn tĩnh điện, mặt bọc nệm, ghế 42 x 45 x 34 cm (nguồn không ghi rõ 34 là cao gì), bàn me tây D50 cao 50 cm.

**19. Ghế Camping** (`ghe-camping`)
- Shop-POS: lựa chọn "Màu sáng" và "Size L" (+20k). Shop-ảnh `a4739fc5`: nhãn "G-camp trắng hồng, 160k/ghế, 115k/bàn", quan sát khung vàng, vải trắng, tay gỗ. Ảnh `e1c1ef66` mang watermark "Lương Sơn, Hotline 0968.58.58.12". Ảnh `831986be`: bản khung đen, lưới đen. POS không ghi Size L lớn hơn bao nhiêu.
- Thị trường [T16] (kiểu tương tự, khung **nhôm**, khác vật liệu): 52 x 50 x 80 cm, gấp 72 x 54,5 cm, 2,5 kg, tải 120 kg, vải Oxford.

**20. Ghế sắt vải bố** (`ghe-sat-vai-bo`)
- Quan sát ảnh `04a08abf` (300x300, nguồn không rõ): khung sáng bóng trông giống inox, lưng và mặt vải đen. Điều này mâu thuẫn với chữ "sắt" trong tên, nên chất liệu khung **cần anh xác nhận**.
- Thị trường: không có nguồn tương đương đã kiểm chứng.

**21. Ghế bar 90cm** (`ghe-bar-90cm`)
- Tên POS có "90cm" nhưng không nói đó là cao mặt ngồi hay cao tổng. Ảnh `97e2554b` chụp 5 ghế cao khác nhau (3 ghế có tựa), mặt gỗ tròn, chân sắt đen, nên không xác định được chiếc nào là bản 90cm.
- Thị trường: không tìm được mẫu chân sắt mặt gỗ 90 cm có thông số đã kiểm.

**22. Bàn trà chanh** (`ban-tra-chanh`)
- Quan sát ảnh `6bc82794`: mặt tròn dạng khay có gờ, màu vàng, chân chữ X gấp. Ảnh `30f99ce9` có nhãn "Bàn 85k/cái", trong khi POS ghi 88k–90k.
- Thị trường [T17], cùng kiểu bàn khay tròn chân gấp: mặt đường kính 42 cm, cao 52 cm, kim loại sơn tĩnh điện.

**23. Bàn CNC** (`ban-cnc`)
- Ảnh `c6fe4b50` có chữ **"QUI PHÚC"** in trên mặt bàn, tức là ảnh hoặc sản phẩm của hãng khác. Quan sát: mặt chữ nhật có khe, chân chữ X gấp.
- Thị trường [T9]: bàn 60 x 40 x 50 cm, sắt sơn tĩnh điện. [T10] (độ tin thấp): bàn CNC 40 x 60 x 53 cm.

**24. Bàn CNC cạnh vuông** (`ban-cnc-canh-vuong`)
- Shop-POS: trường `Kích cỡ` có ba giá trị "Size 40x60" (145k), "Size 50x70" (190k), "size 50x90" (270k). POS không ghi đơn vị và không ghi chiều cao bàn. Quan sát ảnh `1db89d7b` và `6bae58c1`: mặt đen đục lỗ hình thoi, chân gấp.
- Thị trường: [T9] và [T10] chỉ có cỡ 40x60 cao 50–53 cm.

**25. Bàn lá** (`ban-la`)
- Shop-ảnh `6d9de21c`: nhãn "Bàn: 115k", ảnh dùng chung với Ghế lá. Ảnh `a4739fc5` cũng dùng chung với Ghế Camping.
- Thị trường [T11]: bàn 60 x 40 x 50 cm, sắt sơn tĩnh điện.

**26. Bàn giả dày** (`ban-gia-day`)
- Shop-POS: màu "cam, xanh, trắng, hồng" (+10k). Ảnh `0aa68d59` có nhãn "G- 3 mảnh rằn ri, 150k/ghế, 145k/bàn"; giá bàn 145k khớp bản màu lạ trong POS. Quan sát ảnh `8e0f3fd3`: mặt cam đục lỗ, chân chữ X.
- Thị trường: không tìm được nguồn cho tên "giả dày".

**27. Bàn đa giác** (`ban-da-giac`)
- Shop-ảnh `14396e30` (có hotline Minh Phúc): bàn mặt bát giác đục lỗ, chân chữ X. Ảnh này cùng bộ với ảnh CNC lỗ oval, nơi nhãn ghi "Bàn: 160k", trong khi POS ghi 155k.
- Thị trường: không có nguồn.

**28. Xe quầy cafe** (`xe-quay-cafe`)
- Quan sát ảnh `34728e88`: xe màu trắng, mặt gỗ, mái biển hiệu, 2 bánh lớn và bánh xe nhỏ. Trên xe có thương hiệu "Coffee Cùng MIN", tức là ảnh xe của một khách hoặc của bên khác. POS có 2 giá (2.972k và 3.450k) nhưng không ghi khác nhau ở điểm nào.
- Thị trường: chỉ tìm thấy xe đẩy thức ăn hoặc xe đẩy hàng, không cùng loại, nên tôi không dùng.

**29. Lưới ghế lò xo cao** (`luoi-ghe-lo-xo-cao`)
- Ảnh `59f8edcc` mang watermark "Inox Đại Nghĩa". Quan sát: gồm tấm lưng, tấm ngồi và túi ốc vít.
- Thị trường: không có trang thông số.

**Nguồn thị trường** (đều là nhà bán khác, không phải thông số của Minh Phúc). Lưu ý: T1–T3 và T9, T11–T15 cùng một xưởng (Bảo Phát) và dùng văn mẫu, nên tính là **một họ nguồn**, không phải nhiều nguồn độc lập.
- [T1] Bảo Phát, ghế inox lưng cao: https://banghebaophat.com/san-pham/ghe-xep-cafe-inox-lung-cao-loai-tot-re/
- [T2] Bảo Phát, inox lưng thấp: https://banghebaophat.com/san-pham/ban-ghe-xep-cafe-inox-lung-thap/
- [T3] Bảo Phát, bàn ghế xếp inox: https://banghebaophat.com/san-pham/ban-ghe-xep-inox-cafe/
- [T4] Inox Đại Nghĩa, lưng cao 8 zem: https://inoxdainghia.com/ghe-xep-inox-lung-cao-cao-cap-8-zem/
- [T6] Thanh Long GXI-L02 (dừng bán): https://meta.vn/ghe-xep-inox-co-lung-tua-thanh-long-gxi-l02-p59196
- [T7] Inox Đại Nghĩa, ghế sắt lò xo lưng cao: https://inoxdainghia.com/ghe-sat-lo-xo-lung-cao/
- [T8] Chợ Tốt tin 98179849, đã gỡ (410), số liệu chỉ có từ trích đoạn tìm kiếm: https://www.chotot.com/mua-ban-huyen-binh-chanh-tp-ho-chi-minh/98179849.htm
- [T9] Bảo Phát, sắt CNC có tay tựa: https://banghebaophat.com/san-pham/bo-ban-ghe-cafe-xep-gon-co-tay-tua-sat-cnc/
- [T10] Chợ Tốt tin 107640830, đã gỡ (410), số liệu chỉ có từ trích đoạn tìm kiếm: https://www.chotot.com/mua-ban-ban-ghe-huyen-binh-chanh-tp-ho-chi-minh/107640830.htm
- [T11] Bảo Phát, ghế xếp sắt la: https://banghebaophat.com/san-pham/ban-ghe-cafe-xep-gon-ghe-xep-sat-la/
- [T12] Bảo Phát, khung sắt mặt lưới tay gỗ: https://banghebaophat.com/san-pham/ban-ghe-xep-quan-cafe-khung-sat-mat-luoi-tay-go/
- [T14] Bảo Phát, camping sport: https://banghebaophat.com/san-pham/ban-ghe-xep-cafe-camping-sport/
- [T15] Bảo Phát, khung sắt bọc nệm, bàn me tây: https://banghebaophat.com/san-pham/ban-ghe-khung-sat-boc-nem-xep-gon-ban-me-tay/
- [T16] Sumika K39: https://meta.vn/ghe-xep-thu-gian-sumika-k39-p86554
- [T17] Bàn tray ECOMT10: https://dienmaycholon.com/ban/ban-tray-kim-loai-ecomt10-den

## (d) Danh sách câu hỏi cho chủ shop (anh Nguyên)

**Bộ câu hỏi tối thiểu cho mọi ghế** (mục G):
1. Khung làm bằng gì (sắt sơn tĩnh điện, inox 201 hay 304), ống phi bao nhiêu, dày bao nhiêu zem?
2. Mặt ngồi và lưng làm bằng gì (tấm kim loại, lưới Textilene, vải bố hay nệm)?
3. Cao tổng, cao mặt ngồi, rộng, sâu là bao nhiêu cm?
4. Ghế nặng bao nhiêu kg và chịu tải bao nhiêu kg?
5. Có gấp gọn không? Khi gấp dày bao nhiêu?
6. Có để ngoài trời được không?
7. Hiện có những màu nào?

**Bộ câu hỏi tối thiểu cho mọi bàn** (mục B):
1. Mặt và chân bàn làm bằng gì?
2. Kích thước mặt bàn và chiều cao bàn là bao nhiêu cm?
3. Có gấp gọn không?
4. Có để ngoài trời được không?
5. Hiện có những màu nào?

POS không có số liệu bán hàng, nên tôi không suy ra được mẫu nào bán chạy. Thứ tự dưới đây xếp theo giá từ cao xuống thấp; khi giá bằng nhau, mẫu có nhiều biến thể POS hơn đứng trước. Nếu anh biết mẫu nào bán chạy thì nên xếp lại theo đó.

| Ưu tiên | Mẫu | Câu hỏi riêng, ngoài mục G/B |
|---|---|---|
| 1 | Xe quầy cafe | Hai giá 2.972k và 3.450k khác nhau ở điểm nào? Khung sắt hay inox? Kích thước dài x rộng x cao? Mặt quầy bằng gì? Có làm theo yêu cầu không? Ảnh "Coffee Cùng MIN" có được phép dùng không? |
| 2 | Ghế bar 90cm | 90 cm là cao mặt ngồi hay cao tổng? Ghế có tựa lưng không? Mặt ngồi bằng gỗ gì, đường kính bao nhiêu? Có bản cao khác không (ảnh chụp 5 cỡ)? |
| 3 | Bàn CNC cạnh vuông | Kích cỡ ghi theo cm, dài x rộng phải không? Cao bàn bao nhiêu? Mặt sắt đục lỗ dày bao nhiêu? |
| 4 | Ghế Sport | Mục G. Có giống mẫu "camping sport" (khung sắt, lưới Textilene) không? |
| 5 | Ghế Camping | Size L lớn hơn bản thường bao nhiêu? Khung sắt hay nhôm? Vải gì? "Màu sáng" là những màu nào? |
| 6 | Ghế lò xo cao có tay tựa | Mục G. "Vin" trong nhãn ảnh nghĩa là gì? Giá đúng là 155k hay 160k? |
| 7 | Ghế 3 mảnh | Vì sao gọi là "3 mảnh"? Xám đắt hơn đen 5k vì sao? Chất liệu có đúng là nhựa đúc không? |
| 8 | Bàn đa giác | Mục B. Giá đúng là 155k hay 160k? |
| 9 | Ghế bắn lưới vuông chữ thập | Mục G. Mẫu này khác Ghế 3 mảnh ở điểm nào (hiện đang dùng chung ảnh)? |
| 10 | Ghế 3 mảnh ống vuông | Mục G. Ảnh nhãn "3 mảnh đen" có đúng là mẫu này không? |
| 11 | Ghế bắn nệm | Nệm bọc da PU hay vải, mút dày bao nhiêu? Có dùng ngoài trời được không? Có ảnh shop tự chụp không (ảnh hiện tại là của Bảo Phát)? |
| 12 | Ghế 1 mảnh | Mục G. "1 mảnh" là gì? Có ảnh thật của mẫu không (ảnh hiện tại là của Hoaphathcm)? |
| 13 | Ghế CNC lỗ oval | Mục G. Mẫu này khác Ghế CNC ở điểm nào ngoài kiểu lỗ? |
| 14 | Ghế bắn lưới | Mục G. Mẫu này khác Ghế 1 mảnh ở điểm nào (đang dùng chung ảnh)? |
| 15 | Bàn giả dày | "Giả dày" nghĩa là gì? Mặt dày bao nhiêu? Có những cỡ nào? |
| 16 | Ghế kim cương | Mục G. Ngoài vàng còn những màu nào? |
| 17 | Ghế CNC | Mục G. Ngoài vàng còn những màu nào? |
| 18 | Ghế inox cao - lưới | Inox 201 hay 304, dày mấy zem? Cao lưng bao nhiêu? Lưới gì? |
| 19 | Ghế lá | Nan là sắt la hay nhựa? |
| 20 | Ghế lò xo cao | Khung sắt sơn hay inox (ảnh trông như inox)? Có bao nhiêu lò xo? |
| 21 | Bàn CNC | Mục B. Có được dùng ảnh in chữ "QUI PHÚC" không? |
| 22 | Bàn lá | Mục B. |
| 23 | Ghế inox cao - vải | Vải bố hay vải gì? Có những màu nào? |
| 24 | Ghế lò xo thấp | Mục G. |
| 25 | Ghế sắt vải bố | Khung sắt hay inox (ảnh trông như inox)? |
| 26 | Ghế inox thấp - lưới | Mục G. |
| 27 | Ghế inox lưng thấp - vải | Mục G. |
| 28 | Bàn trà chanh | Mặt khay đường kính bao nhiêu? Cao bao nhiêu? Mặt khay có nhấc rời được không? |
| 29 | Lưới ghế lò xo cao | Lắp vừa mẫu nào? Kích thước tấm lưng và tấm ngồi? Có kèm ốc không? Có những màu nào? |

## (e) Câu hỏi chưa giải quyết và rủi ro

1. **Nhóm "Ghế nhựa đúc"** (`taxonomy.ts`, gồm 8 mẫu từ CNC đến Sport) có thể đặt sai tên. Ảnh cho thấy tấm kim loại đục lỗ, nan dẹt hoặc vải trên khung ống. Không có dữ liệu shop nào xác nhận là nhựa. Nếu sai, trang danh mục và schema hiện đang ghi sai chất liệu, nên cần anh xác nhận trước khi làm giàu trang sản phẩm.
2. **Ảnh của bên thứ ba trên trang sản phẩm**: Hoaphathcm.vn (ghế 1 mảnh, ghế bắn lưới), Bảo Phát (ghế bắn nệm, có 2 hotline), Lương Sơn (ghế camping, có hotline), Lan Anh INC, 5giay.vn, QUI PHÚC (bàn CNC), Inox Đại Nghĩa (lưới). Trang hiện đang hiển thị số điện thoại của đối thủ, và việc dùng các ảnh này có rủi ro bản quyền.
3. **Ảnh dùng chung hoặc gắn nhầm**: `aea1ed2b` dùng cho Ghế 1 mảnh và Ghế bắn lưới; `fe3ddd45` dùng cho Ghế 3 mảnh và Ghế bắn lưới vuông chữ thập; `6d9de21c` dùng cho Ghế lá và Bàn lá; `a4739fc5` dùng cho Ghế Camping và Bàn lá. Nhãn ảnh cũng có chỗ không khớp tên mẫu: "3 mảnh đen" đang gắn cho mẫu ống vuông, "3 mảnh rằn ri" gắn cho Bàn giả dày, "Lò xo Thấp" gắn cho Bàn trà chanh.
4. **Nhãn giá trên ảnh lệch giá POS**: 3 mảnh đen 150k so với 155k; loxo vin 155k so với 160k; bàn trà chanh 85k so với 88–90k; bàn CNC lỗ oval 160k so với bàn đa giác 155k. Khách sẽ thấy hai giá khác nhau trên cùng một trang.
5. **Facebook vẫn chưa đọc được.** Nếu anh có thể xuất album hoặc chép các bài có ghi thông số, đó sẽ là nguồn "shop" tốt nhất. Hiện không có thông số nào từ Facebook.
6. **Ghế sắt vải bố và Ghế lò xo cao**: ảnh trông như khung inox nhưng tên gợi ý sắt. Tôi chưa xác định được.
7. **Không có số liệu bán hàng**, nên thứ tự ưu tiên ở phần d chỉ dựa trên giá.

Phạm vi chưa làm: không mở Shopee, Lazada hay TikTok Shop (thường chặn công cụ fetch, và giá trên đó hay là giá ảo). Không đọc được trang sản phẩm của Hoaphathcm và Lương Sơn, là hai nguồn gốc của ảnh, vì không tìm thấy URL sản phẩm. Hai trang đó có thể chứa thông số khớp nhất cho Ghế 1 mảnh, Ghế bắn lưới và Ghế Camping.
