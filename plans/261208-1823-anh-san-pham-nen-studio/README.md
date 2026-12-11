# Ảnh sản phẩm POS làm lại theo một concept nền studio

Trạng thái: **đã crawl + làm lại xong 30 ảnh cho 25/29 mẫu** (2026-12-08); **đã gắn lên site** (2026-12-11): ảnh ở `public/images/products/`, danh sách ở `src/lib/catalog/studio-images.ts`. Bản `images/studio/` không đưa vào git vì trùng `public/`.

## Concept
- Nền studio màu sand, quầng sáng ở giữa (`#F7F1E8` → `#E9DFD1`), khớp token `--color-sand: #EFE6DA` của site.
- Ảnh vuông 1200×1200, sản phẩm vừa khung 940 px căn giữa, bóng đổ mềm dưới chân, webp q84 (tổng 1,4 MB).
- Giữ nguyên sản phẩm thật: chỉ thay nền và bỏ đồ thừa, không vẽ lại sản phẩm (trừ 2 ảnh ghi bên dưới).

## Nguồn và cách làm
1. Crawl: `scripts/list-model-images.mjs` nhóm biến thể trong `src/data/catalog-snapshot.json` theo `MODEL_MAP` (dùng chính `groupCatalog` của repo) → 29 mẫu, 41 ảnh trên content.pancake.vn. Bản gốc ở `images/raw/` (không đưa vào git).
2. Tách nền: `rmbg -m briaai` cho ảnh bộ bàn ghế chụp ngoài đường; Apple Vision (`scripts/cutout.swift`) cho ảnh nền trắng và vài ảnh nó tách sạch hơn.
3. Ảnh còn nhãn giá, ni-lông, ghế bị cắt dở: `codex exec` (công cụ sửa ảnh của codex, `scripts/codex-clean.sh`) xóa đúng phần chỉ định, rồi tách nền lại để nền và bóng giống mọi ảnh khác. 8 ảnh đi qua bước này.
4. Ghép nền: `scripts/compose-studio.sh`.

`images/manifest.json` ghi cho từng ảnh: mẫu, ảnh gốc, URL POS, cách xử lý, ghi chú. `images/contact-sheet.jpg` là ảnh tổng xem nhanh.

## Cần shop xác nhận
- **Codex vẽ bù phần bị khuất:** `ghe-lo-xo-cao-co-tay-tua-1` (2 chân bàn) và `ghe-lo-xo-cao-1` (khung bên phải). So với hàng thật trước khi dùng.
- **Ảnh gốc mờ:** `ban-cnc-canh-vuong-1` (gốc 188×194) và `ghe-sat-vai-bo-1` (gốc 300×300). Nên chụp lại.
- **POS có thể gắn nhầm ảnh:** `ghe-3-manh` và `ghe-ban-luoi-vuong-chu-thap` dùng cùng một ảnh.
- `ban-tra-chanh-2`: ghế bên phải bị cắt dở từ ảnh gốc.

## Không làm lại (để shop chụp ảnh mới)
4 mẫu chỉ có ảnh mang watermark, logo hoặc SĐT của bên khác. Mình không xóa watermark của người khác:
- `ghe-1-manh`: Hoaphathcm.vn
- `ghe-inox-lung-thap-vai`: LAN ANH INC
- `ghe-ban-nem`: SĐT 0866 510 188 / 0899 511 388
- `luoi-ghe-lo-xo-cao`: chữ ký "Đại Nghĩa" in đè lên sản phẩm

Ngoài ra loại thêm 3 ảnh của bên khác ở mẫu vẫn còn ảnh khác (`ghe-ban-luoi--1`, `ghe-camping--1`, `ghe-inox-thap-luoi--2` có 5giay.vn) và vài ảnh trùng hoặc quá xấu; lý do ghi ở `excluded` trong manifest.

## Việc tiếp theo
- Đưa ảnh lên site: chép `images/studio/` vào `public/images/products/`, thêm trường ảnh bìa vào `src/lib/catalog/model-map.ts`, và để trang sản phẩm, danh mục, trang chủ ưu tiên ảnh này trước ảnh POS (đúng hướng D1 trong `plans/reports/261208-1451-research-tang-toc-build-va-giao-dien.md`).
- Shop chụp 4 mẫu còn thiếu và 2 mẫu ảnh mờ, rồi chạy lại các script với ảnh mới.

## Câu hỏi chưa giải quyết
1. Ảnh nền studio thay hẳn ảnh POS, hay chỉ làm ảnh bìa và vẫn giữ ảnh POS trong gallery?
2. Ảnh của các bên Hoaphathcm, Lan Anh, 5giay… có phải ảnh nhà cung cấp cho phép shop dùng không? Nếu có quyền thì làm lại được 4 mẫu đang thiếu.
