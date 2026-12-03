---
phase: 2
title: "Gom mẫu, bảng map, danh mục"
status: done
priority: P1
effort: "chưa ước"
dependencies: [1]
---

# Phase 02: Gom variation thành mẫu công khai, bảng map ghim slug, danh mục

## Goal
Mỗi mẫu = 1 trang; slug/tên/danh mục ghim trong code (không sinh từ tên POS); 101 variation của fixture chia đúng 29 mẫu; variation không map được được trả về để guard (phase 03) làm FAIL build.

## Quyết định (mặc định đã chọn, Fable trước-plan §4)
- Đơn vị trang công khai = **mẫu**, không phải variation (Astra 2).
- Khoá map = **tên chuẩn hoá** → mẫu; ngoại lệ ghim theo `id` variation POS (`pinnedVariationIds`). Không dùng `display_id` (trùng đuôi mã giữa mẫu khác nhau: `GCF011`, `GCF019`, `GCF010`; có tiền tố "Sao chép ").
- Bỏ qua `categories` của POS (97 "Bàn Ghế Cafe", 4 rỗng — spike dòng 6): danh mục lấy từ bảng map.
- Gộp im lặng: khác nhà cung cấp, chính tả, đồng nghĩa. Khác màu/size → cùng trang, hiện **lựa chọn** có nhãn, giá, ảnh. Khác kết cấu/chất liệu → tách trang.
- Giá "từ X đ" = min `retailPrice` các variation đang bán của mẫu; mỗi lựa chọn hiện min giá của lựa chọn đó.

## Chuẩn hoá tên (`normalizeName`)
NFC, lowercase; bỏ token nhà cung cấp `bq|btd|hl|pak` (đứng riêng hoặc sau `-`); bỏ `sao chép`; `café→cafe`; `caming→camping`; `(lùn)`→ rỗng, `lùn→thấp`; `ba mảnh→3 mảnh`; gộp `-`/khoảng trắng; trim.

## Bảng map (29 mẫu; giá từ fixture TSV 01/12)

| slug | Tên hiển thị | Danh mục / nhóm | Alias chuẩn hoá → nhãn lựa chọn | Giá từ |
|---|---|---|---|---|
| ghe-cnc | Ghế CNC | ghe-cafe / nhựa đúc | ghế cnc | 130.000 |
| ghe-cnc-lo-oval | Ghế CNC lỗ oval | ghe-cafe / nhựa đúc | ghế cnc lỗ oval | 145.000 |
| ghe-la | Ghế lá | ghe-cafe / nhựa đúc | ghế lá | 115.000 |
| ghe-kim-cuong | Ghế kim cương | ghe-cafe / nhựa đúc | ghế kim cương | 135.000 |
| ghe-1-manh | Ghế 1 mảnh | ghe-cafe / nhựa đúc | ghế 1 mảnh | 150.000 |
| ghe-3-manh | Ghế 3 mảnh | ghe-cafe / nhựa đúc | ghế 3 mảnh xám → Xám; ghế 3 mảnh đen → Đen | 155.000 |
| ghe-3-manh-ong-vuong | Ghế 3 mảnh ống vuông | ghe-cafe / nhựa đúc | ghế 3 mảnh ống vuông | 150.000 |
| ghe-sport | Ghế Sport | ghe-cafe / nhựa đúc | ghế sport | 185.000 |
| ghe-inox-cao-luoi | Ghế inox cao - lưới | ghe-cafe / inox | ghế inox cao lưới | 108.000 |
| ghe-inox-cao-vai | Ghế inox cao - vải | ghe-cafe / inox | ghế inox cao vải | 105.000 |
| ghe-inox-thap-luoi | Ghế inox thấp - lưới | ghe-cafe / inox | ghế inox thấp lưới | 100.000 |
| ghe-inox-lung-thap-vai | Ghế inox lưng thấp - vải | ghe-cafe / inox | ghế inox lưng thấp vải | 95.000 |
| ghe-lo-xo-cao | Ghế lò xo cao | ghe-cafe / lò xo | ghế lò xo cao | 115.000 |
| ghe-lo-xo-cao-co-tay-tua | Ghế lò xo cao có tay tựa | ghe-cafe / lò xo | ghế lò xo cao có tay tựa | 160.000 |
| ghe-lo-xo-thap | Ghế lò xo thấp | ghe-cafe / lò xo | ghế lò xo thấp | 105.000 |
| ghe-ban-luoi | Ghế bắn lưới | ghe-cafe / bắn lưới, bắn nệm | ghế bắn lưới → Tiêu chuẩn; ghế bắn lưới màu trắng → Màu trắng | 140.000 |
| ghe-ban-luoi-vuong-chu-thap | Ghế bắn lưới vuông chữ thập | ghe-cafe / bắn lưới, bắn nệm | ghế bắn lưới vuông chữ thập | 155.000 |
| ghe-ban-nem | Ghế bắn nệm | ghe-cafe / bắn lưới, bắn nệm | ghế bắn nệm | 150.000 |
| ghe-camping | Ghế Camping | ghe-cafe / camping | ghế camping → Tiêu chuẩn; ghế camping màu sáng → Màu sáng; ghế camping size l → Size L | 155.000 |
| ghe-sat-vai-bo | Ghế sắt vải bố | ghe-cafe / sắt vải bố | ghế sắt vải bố | 105.000 |
| ghe-bar-90cm | Ghế bar 90cm | ghe-cafe / bar | ghế bar 90cm | 240.000 |
| ban-tra-chanh | Bàn trà chanh | ban-cafe / trà chanh | bàn trà chanh | 88.000 |
| ban-cnc | Bàn CNC | ban-cafe / nhựa | bàn cnc | 115.000 |
| ban-cnc-canh-vuong | Bàn CNC cạnh vuông | ban-cafe / nhựa | bàn cnc cạnh vuông → nhãn theo `fields` Size: 40x60 / 50x70 / 50x90 | 145.000 |
| ban-la | Bàn lá | ban-cafe / nhựa | bàn lá | 115.000 |
| ban-gia-day | Bàn giả dày | ban-cafe / nhựa | bàn giả dày → Tiêu chuẩn; bàn giả dày màu lạ( cam, xanh, trắng, hồng) → Màu lạ (cam, xanh, trắng, hồng) | 135.000 |
| ban-da-giac | Bàn đa giác | ban-cafe / nhựa | bàn đa giác | 155.000 |
| xe-quay-cafe | Xe quầy cafe | xe-quay-cafe | xe quầy cafe | 2.972.000 |
| luoi-ghe-lo-xo-cao | Lưới ghế lò xo cao | phu-kien / lưới ghế | lưới ghế lò xo cao | 55.000 |

Danh mục (`taxonomy.ts`): hub "Bàn ghế cafe" → `ghe-cafe` "Ghế cafe" (nhóm: nhựa đúc, inox, lò xo, bắn lưới/bắn nệm, camping, sắt vải bố, bar), `ban-cafe` "Bàn cafe" (trà chanh, nhựa), `xe-quay-cafe` "Xe quầy cafe", `phu-kien` "Phụ kiện" (lưới ghế). Nhóm con là mục trên trang danh mục, **không** thành URL (mặc định câu hỏi Q3).

Mã công khai trong tin Zalo/lead = `slug` (không lộ mã nhà cung cấp).

## Files
- Create: `src/lib/catalog/normalize.ts`, `src/lib/catalog/model-map.ts` (bảng trên, dạng dữ liệu), `src/lib/catalog/taxonomy.ts`, `src/lib/catalog/group.ts` (`groupCatalog(variations) → { models: PublicModel[], unmapped: CatalogVariation[] }`).
- Create: `tests/catalog-normalize.test.mjs`, `tests/catalog-group.test.mjs`.

## Tests Before (đỏ trước)
1. `normalizeName` cho từng cặp spike: `"Ghế caming - HL- Màu Sáng"→"ghế camping màu sáng"`, `"Ghế Inox lưng thấp (lùn) - Vải"→"ghế inox lưng thấp vải"`, `"Ghế ba mảnh đen - HL"→"ghế 3 mảnh đen"`, `"Xe quầy café- HL"→"xe quầy cafe"`, `"Ghế inox lùn - lưới - HL"→"ghế inox thấp lưới"`, `"Bàn trà chanh -PAK"→"bàn trà chanh"`.
2. Golden trên fixture 101 dòng: đúng 29 mẫu; theo danh mục 21/6/1/1; mỗi variation thuộc đúng 1 mẫu (tổng = 101, không trùng); `unmapped=[]`. 29 cặp `slug → priceFrom` và `slug → số variation` là **hằng số viết tay trong file test** (chép từ bảng trên), không đọc từ `model-map.ts`. <!-- Fable C5 -->
3. Bất biến bảng map: slug duy nhất, khớp `/^[a-z0-9]+(-[a-z0-9]+)*$/`; alias không thuộc 2 mẫu; mọi danh mục/nhóm trong map tồn tại trong taxonomy.
4. Không lộ: `title` và nhãn lựa chọn mọi mẫu không khớp `/\b(BQ|BTD|HL|PAK)\b|Sao chép|caming/i`.
5. `ban-cnc-canh-vuong` có 3 lựa chọn `40x60/50x70/50x90` giá 145.000/190.000/270.000 (hoa/thường `Size`/`size` gộp).
6. Variation tên lạ (`"Ghế mới toanh - BQ"`) → nằm trong `unmapped`, không bị bỏ lặng lẽ, không tạo mẫu.
7. Variation `isHidden`/`isLocked`/`isRemoved` → loại khỏi mẫu và khỏi `unmapped` (`product.is_published` không dùng để lọc — Q17). <!-- Red Team: filter flags -->
8. 4 variation không có category POS (`HL-XECAFE01`, `XECAFE01`, `PAK-BCF003`, `PAK-BCF002`) vẫn map đúng mẫu.

## Steps
1. Test 1–8. 2. `normalize.ts` (idempotent; tên đầu vào là `product.name` qua projection phase 01). 3. `model-map.ts` + `taxonomy.ts`. 4. `group.ts`: lọc không-đang-bán → chuẩn hoá → tra alias (hoặc `pinnedVariationIds`) → gom; ảnh mẫu = hợp các ảnh, khử trùng, giữ thứ tự. Không dùng `enum`/parameter property (`erasableSyntaxOnly`).

## Tests After
`pnpm test` → 0; `pnpm run check` → 0.

## Regression gate
Như phase 01.

## Risk
- Gộp sai → trang hiện giá của sản phẩm khác; "từ X" là min giữa nhà cung cấp (vd inox cao lưới 108.000 HL vs 130.000 BQ) — sale phải bán được giá đó (câu hỏi Q2).
- Sale đổi tên trên POS → alias không khớp → build FAIL (đúng brief). Giảm tần suất: tên chuẩn hoá trùng alias có sẵn tự nhập; tên mới thật mới FAIL; bot mở PR đề xuất alias (phase 10).
