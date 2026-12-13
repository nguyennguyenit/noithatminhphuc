# Ảnh sản phẩm POS làm lại theo một concept nền studio

Trạng thái: **đã gắn lên site** (2026-12-11), ảnh ở `public/images/products/`, danh sách ở `src/lib/catalog/studio-images.ts`. **2026-12-14:** bản tách nền + ghép nền bị răng cưa và sót nền, nên đã thay cả 30 ảnh (25/29 mẫu) bằng ảnh codex tạo lại từ ảnh thật, giữ nguyên tên file.

## Concept
- Nền be trơn `#F3ECE2`, không đường chân trời, không đồ thừa; bóng tiếp đất mềm; sản phẩm chiếm khoảng 80% khung, góc ba phần tư như ảnh gốc.
- Ảnh vuông 1200×1200 kèm bản 800 và 480, webp q84 (tổng 6 MB cho 90 file).

## Nguồn và cách làm
1. Crawl: `scripts/list-model-images.mjs` nhóm biến thể trong `src/data/catalog-snapshot.json` theo `MODEL_MAP` → 29 mẫu, 41 ảnh trên content.pancake.vn. Bản gốc ở `images/raw/` (không đưa vào git).
2. Tạo ảnh: `scripts/codex-studio.sh <ảnh gốc> <tên> ["ghi chú"]` gửi ảnh thật cho `codex exec` kèm prompt yêu cầu giữ đúng hình dáng, màu, chất liệu, số món, chỉ đổi nền và ánh sáng. Ảnh ra ở `$WORK/gen/<tên>.png`. Mặc định model `gpt-6-luna`, reasoning `low` (khoảng 40–60k token một ảnh); đổi bằng `CODEX_MODEL`, `CODEX_EFFORT`. Nếu model không tự lưu file, script lấy ảnh trong `generated_images/<session id>/` của codex.
3. Chạy hàng loạt: `WORK=... JOBS=3 python3 scripts/run-codex-studio-batch.py` đọc `scripts/codex-studio-jobs.tsv` (tên ra, ảnh gốc, ghi chú riêng), bỏ qua ảnh đã có, dừng khi codex báo hết quota.
4. Xuất cho site: `scripts/export-studio.sh <png> public/images/products <tên>` đo màu 4 góc rồi chỉnh từng kênh để nền về đúng `#F3ECE2`, ghi 3 cỡ webp. `ban-la-2` dùng chung ảnh ra với `ghe-camping-1` (cùng ảnh gốc).

Lưu ý: codex dùng quota của tài khoản đang đăng nhập (`CODEX_HOME`). Terminal của Orca trỏ tới tài khoản đang chọn trong Orca, còn shell thường dùng `~/.codex`, nên chạy batch trong terminal Orca khi đã đổi tài khoản.

Cách cũ (tách nền bằng `rmbg`/Apple Vision rồi ghép nền với `compose-studio.sh`, `codex-clean.sh`, `cutout.swift`) vẫn để trong `scripts/` để tham khảo.

`images/manifest.json` ghi cho từng ảnh: mẫu, ảnh gốc, URL POS, model đã dùng, ghi chú. `images/contact-sheet.jpg` là ảnh tổng xem nhanh.

## Cần shop xác nhận
- **`ghe-lo-xo-cao-co-tay-tua-1`:** ảnh gốc thấy rõ 2 ghế và 2 ghế cắt dở phía trước; ảnh mới vẽ đủ 4 ghế có tay vịn. Xác nhận bộ này bán 4 ghế.
- **`ghe-lo-xo-cao-1`:** AI vẽ bù phần khung bên phải bị cắt trong ảnh gốc.
- **`xe-quay-cafe-1`:** chữ lớn trên xe giữ đúng; chữ nhỏ trong bảng menu do AI vẽ lại, có thể sai chữ khi phóng to.
- **`ban-cnc-1`:** chữ dập trên mặt bàn chỉ còn mờ.
- **Ảnh gốc mờ, AI vẽ lại nét:** `ban-cnc-canh-vuong-1` (gốc 188×194, ảnh mới chỉ còn bàn) và `ghe-sat-vai-bo-1` (gốc 300×300). Nên so với hàng thật hoặc chụp lại.
- **POS có thể gắn nhầm ảnh:** `ghe-3-manh` và `ghe-ban-luoi-vuong-chu-thap` dùng cùng một ảnh gốc.

## Không làm lại (để shop chụp ảnh mới)
4 mẫu chỉ có ảnh mang watermark, logo hoặc SĐT của bên khác. Mình không xóa watermark của người khác:
- `ghe-1-manh`: Hoaphathcm.vn
- `ghe-inox-lung-thap-vai`: LAN ANH INC
- `ghe-ban-nem`: SĐT 0866 510 188 / 0899 511 388
- `luoi-ghe-lo-xo-cao`: chữ ký "Đại Nghĩa" in đè lên sản phẩm

Ngoài ra loại thêm 3 ảnh của bên khác ở mẫu vẫn còn ảnh khác (`ghe-ban-luoi--1`, `ghe-camping--1`, `ghe-inox-thap-luoi--2` có 5giay.vn) và vài ảnh trùng hoặc quá xấu; lý do ghi ở `excluded` trong manifest.

## Việc tiếp theo
- Shop chụp 4 mẫu còn thiếu và 2 mẫu ảnh mờ, rồi chạy lại các script với ảnh mới.

## Câu hỏi chưa giải quyết
1. Ảnh nền studio thay hẳn ảnh POS, hay chỉ làm ảnh bìa và vẫn giữ ảnh POS trong gallery?
2. Ảnh của các bên Hoaphathcm, Lan Anh, 5giay… có phải ảnh nhà cung cấp cho phép shop dùng không? Nếu có quyền thì làm lại được 4 mẫu đang thiếu.
