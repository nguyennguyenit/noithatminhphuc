# Fable — đề nghiệm thu đợt 1 (A1–A12)

Agent `fable` (COUNSEL), job `FablePostPlan` (cùng gói đã duyệt), model `anthropic/claude-fable-5-2:high`, 2026-12-01 ~06:55. Gửi theo luật anh 06:49 (agent cook không tự ra đề nghiệm thu). Nguyên văn đề Fable gửi qua IRC:

A1 — SỬA (chặt hơn). Listing chỉ được nhận khi đủ cả 5:
 (a) `data` là mảng ở mọi trang; (b) `total_entries` là số nguyên ≥ 0 và BẰNG NHAU ở mọi trang (không chỉ đầu/cuối); (c) tổng số dòng = `total_entries`; (d) `id` duy nhất; (e) không có trang rỗng trước khi đủ số dòng.
 Số trang lấy theo `total_pages` của trang 1, trần cứng 50 trang (vượt → `unstable-pagination`).
 Lệch → đọc lại TOÀN BỘ; tổng tối đa 3 lượt đọc (1 + 2 lần đọc lại) → vẫn lệch → `unstable-pagination`, exit 2. Lượt đọc lại không dùng chung ngân sách retry của A2.
 `total_entries = 0` + `data = []` là listing hợp lệ → trả rỗng → chốt chặn `empty` → exit 1 (không phải 2).
 Test: id trùng (tổng vẫn 101); thiếu 1 dòng; `total_entries` đổi giữa trang 1 và 2; lượt 1 lệch + lượt 2 đúng → thành công, đếm đúng số request.

A2 — SỬA. Ngân sách: mỗi request 1 lần gọi + tối đa 3 retry (tính riêng từng trang). Timeout mỗi lần gọi 15 s (chấp nhận; tiêm được). Backoff 1 s, 2 s, 4 s (`sleep` tiêm được).
 Retry: lỗi mạng, timeout, 5xx, 429, thân 200 không phải JSON.
 KHÔNG retry: 400/401/403/404/422 và mọi 4xx khác; thân 200 có `success:false`; **429 có `error_code` 109** (IP bị khoá vì sai key — retry chỉ làm tệ hơn) → lỗi `key-rejected`.
 `Retry-After`: có và ≤ 30 s → chờ đúng số đó thay backoff; > 30 s → dừng ngay.
 Test đếm số lần gọi: 503×3 rồi 200 → 4 lần gọi, thành công; 503×4 → 4 lần gọi, lỗi; 403 → đúng 1 lần gọi; 429+109 → đúng 1 lần gọi; 429+`Retry-After: 2` → sleep giả nhận 2000 ms; `Retry-After: 600` → 1 lần gọi.

A3 — SỬA. Đề: client KHÔNG BAO GIỜ gửi request tới `Location`, và 3xx dừng ngay, không retry.
 Dùng `redirect: 'manual'` (không phải `'error'`): status 3xx hoặc `response.type === 'opaqueredirect'` → `PosFetchError(reason:'redirect')`. Lý do: với `'error'`, fetch thật ném `TypeError` giống lỗi mạng → sẽ bị retry theo A2, nên "không retry" không kiểm được bằng fetch thật. Không đọc, không log `Location`.
 Test bằng server loopback thật (không phải fetch giả): mock A trả 302 → mock B; kỳ vọng A nhận đúng 1 request, B nhận 0, lỗi `redirect`, canary không lộ. Sửa `phase-01:24,36` cho khớp.

A4 — SỬA (nêu rõ biên). So trên `URL` đã parse, không so chuỗi:
 - Production: `protocol=https:`, `hostname=pos.pages.fm`, không port (hoặc 443), path đúng `/api/v1` (cho phép `/` cuối), không userinfo, không query, không hash.
 - Loopback: `protocol=http:` (https loopback → từ chối), `hostname ∈ {127.0.0.1, localhost, [::1]}`, port/path tuỳ ý, không userinfo, không query, không hash.
 - Rỗng/không đặt → mặc định production.
 Khác → lỗi `pos-base-url`, exit 2, 0 request; thông báo lỗi KHÔNG in lại giá trị thô (có thể chứa user:pass).
 Bảng test tối thiểu: nhận `https://pos.pages.fm/api/v1`, `…/api/v1/`, `http://127.0.0.1:9/x`, `http://localhost:9`, `http://[::1]:9`; từ chối `http://pos.pages.fm/api/v1`, `https://pos.pages.fm/api/v2`, `https://pos.pages.fm:8443/api/v1`, `https://pos.pages.fm.evil.test/api/v1`, `https://u:p@pos.pages.fm/api/v1`, `http://u:p@127.0.0.1:9`, `http://0.0.0.0:9`, `https://127.0.0.1:9`, `ftp://127.0.0.1`, `http://evil.test`. Test CLI giữ theo C3.

A5 — SỬA (liệt kê đủ bề mặt + đối chứng dương). Canary `KEY-CANARY-123` không xuất hiện ở:
 - lỗi: `message`, `stack`, `String(err)`, `util.inspect(err,{depth:null})`, `JSON.stringify(err)`, mọi own property; `err.cause === undefined`. `PosFetchError` chỉ mang `{reason, status?, page?}`.
 - mọi dòng logger tiêm vào (kể cả log retry).
 - stdout + stderr CLI trên TỪNG đường thoát: thành công (0), chốt chặn FAIL (1), 500, timeout, redirect, base URL sai, thân 200 không phải JSON, 429+109 (đều 2).
 - `catalog-snapshot.json` + `.meta.json`.
 Đối chứng dương bắt buộc (C4): ở lần chạy thành công mock ghi nhận `api_key=KEY-CANARY-123`; thiếu đối chứng → tiêu chí coi như CHƯA đạt.
 Fetch giả cho test lỗi phải ném `TypeError('fetch failed '+url, {cause:new Error(url)})` như `phase-01:37`.

A6 — SỬA (thêm 4 biên). Giữ: 0 ok · 1 chốt chặn FAIL (lớp cứng hoặc mềm) · 2 cấu hình/lỗi fetch; live thiếu baseline → 2; `--first-snapshot` chỉ lớp cứng.
 Thêm: (1) **baseline tồn tại mà vẫn truyền `--first-snapshot` → exit 2** (không cho dùng cờ này để né lớp mềm). (2) lệnh/cờ lạ, exception không lường → 2; không bao giờ ra 0 hay 1 do lỗi chương trình. (3) exit 1 phải in ĐỦ mọi mã vi phạm kèm slug/tên chuẩn hoá, không dừng ở mã đầu. (4) `snapshot --out`: chốt chặn FAIL hoặc lỗi fetch → KHÔNG ghi/không đè file, exit 1/2.
 `price-too-low` thuộc lớp cứng (xem A10) nên chạy cả khi `--first-snapshot`.

A7 — SỬA. Không tự so với chính mình (xanh vô nghĩa, dễ đọc nhầm là "đã kiểm"). Đề:
 - Nguồn = snapshot, không truyền `--baseline` → lớp mềm **BỎ QUA có ghi rõ**: in `soft-layer: skipped (source=snapshot)`; lớp cứng vẫn chạy đủ trên snapshot; exit theo lớp cứng.
 - Nguồn = snapshot, có `--baseline <file khác>` → lớp mềm CHẠY (đây là cách kiểm PR cập nhật snapshot: snapshot mới so snapshot cũ).
 - `--snapshot` và `--baseline` cùng một đường dẫn → exit 2.
 - Nguồn = live → lớp mềm bắt buộc, theo A6.
 Test: snapshot-fixture không baseline → 0 + stdout có `skipped`; snapshot đã sửa 1 giá +50% so baseline fixture → 1 `price-jump`.

A8 — CHẤP NHẬN, thêm 1 biên. "Đang bán" = không `is_removed`, không `is_hidden`, không `is_locked`; không lọc `product.is_published`.
 Giá trị cờ: `true` hoặc `1` → ẩn; `false`, `0`, `null`, vắng → đang bán; **giá trị khác (chuỗi, số khác) → chốt chặn FAIL `bad-field`, exit 1** (không đoán).
 Variation ẩn bị loại khỏi: mẫu, `unmapped`, số đếm 80%, snapshot. Lần đọc A3 phải ghi số variation ẩn/khoá/xoá thật (spike: đều 0) để anh xác nhận Q17 trước đợt 2.

A9 — SỬA (chốt cho hết mơ hồ; chữ hiện cho khách anh soát ở PR đợt 2, Q2).
 - Lựa chọn của một variation = nhãn alias (theo bảng phase-02) + các `fields.value` theo thứ tự field; khoá gộp so không phân biệt hoa/thường và khoảng trắng thừa; nhãn hiển thị lấy value đã trim (vd `40x60`). Có cả alias lẫn field → nối bằng ` / `.
 - Không có nhãn alias, không có field → `Tiêu chuẩn`.
 - Mẫu chỉ có đúng 1 lựa chọn → `options = []` (không hiện "Tiêu chuẩn" đơn lẻ).
 - Giá lựa chọn = min `retailPrice` các variation đang bán của lựa chọn đó.
 - Thứ tự: giá tăng dần; hoà → thứ tự alias trong bảng map; còn hoà → nhãn.
 - Ảnh mẫu = hợp ảnh các variation, khử trùng theo URL nguyên văn, duyệt theo (thứ tự lựa chọn, rồi `id` variation). Kết quả KHÔNG phụ thuộc thứ tự POS trả về.
 Golden viết tay trong test (đúng 5 mẫu có lựa chọn, 24 mẫu còn lại `options=[]`):
   ghe-3-manh: Đen 155.000 · Xám 160.000
   ghe-ban-luoi: Tiêu chuẩn 140.000 · Màu trắng 140.000
   ghe-camping: Tiêu chuẩn 155.000 · Màu sáng 155.000 · Size L 175.000
   ban-gia-day: Tiêu chuẩn 135.000 · Màu lạ (cam, xanh, trắng, hồng) 145.000
   ban-cnc-canh-vuong: 40x60 145.000 · 50x70 190.000 · 50x90 270.000
 Test thêm: xáo thứ tự đầu vào → `models` deep-equal.

A10 — SỬA (công thức số nguyên, hai chiều).
 - `price-jump`: FAIL khi `|mới − mốc| × 100 > mốc × 30` (cả tăng lẫn giảm; đúng 30% qua). Test: mốc 100.000 → 130.000 qua, 130.001 FAIL, 70.000 qua, 69.999 FAIL.
 - Mẫu có trong map nhưng không có trong mốc → bỏ `price-jump` cho mẫu đó; mẫu có trong mốc nhưng không còn trong map → bỏ qua.
 - `price-too-low`: `priceFrom < 10.000` → FAIL, thuộc LỚP CỨNG (chạy cả khi không có mốc, `--first-snapshot`, nguồn snapshot). 9.999 FAIL, 10.000 qua.
 - `variation-drop`: FAIL khi `hiện × 100 < mốc × 80`. Với mốc 101: 81 qua, 80 FAIL.
 - Sau khi chia `currencyDivisor`, `retailPrice` phải là số nguyên > 0; không nguyên → `missing-field`.

A11 — SỬA (chặt hơn: danh sách cho phép, không chỉ danh sách cấm). Cả 3 lệnh phải đúng như sau:
   git cat-file -e 901cbe0c^{commit}; echo base=$?        # 0
   git diff --quiet 901cbe0c...HEAD -- src/pages src/components src/layouts .cursor package.json pnpm-lock.yaml astro.config.mjs vercel.json; echo diff=$?   # 0 (128 = lỗi, không phải đạt)
   git diff --name-only 901cbe0c...HEAD | grep -vE '^(src/lib/catalog/|scripts/catalog\.mjs$|tests/|tsconfig\.json$|plans/)'; echo extra=$?   # 1 (không dòng nào lọt)
 Thêm: `git diff --quiet 901cbe0c...HEAD -- tests/featured-products.test.mjs tests/lead-endpoint.test.mjs` → 0 (không sửa test cũ). Đợt 1 không thêm dependency.

A12 — CHẤP NHẬN + nêu ngưỡng. Không thêm check prove; không chạm `.cursor/**`.
 - Trước prove: `git status --porcelain` rỗng.
 - `prove` exit 0; C1 exit 0; không đặt `VERIFY_SKIP_STATIC`.
 - `launch.json.gitSha` = `git rev-parse HEAD` (40 ký tự).
 - Tập id check và trạng thái pass/fail từng id GIỐNG HỆT baseline `ban-gon/dot-1-baseline/20261201-063417` (62 check: 61 pass, 0 fail, 1 observation `home-third-party-requests`). Khác (kể cả do nội dung Sanity đổi) → DỪNG và báo, không tự sửa harness, không chạy lại cho tới khi xanh.
 - `pnpm test`: fail 0, skipped 0, todo 0; ghi số test thật. `pnpm run check` 0. `env -u PANCAKE_POS_SHOP_API_KEY pnpm build` 0.
 - Báo cáo ghi nguyên câu: prove xanh ở đợt 1 chỉ chứng minh không hồi quy; chốt chặn mới ở mức thư viện + CLI, chưa nằm trong `astro build`.

Suy luận chưa chạy (Fable): hành vi `redirect:'manual'` của fetch Node trả response 3xx thật (A3) — vì vậy đề cho cả nhánh `opaqueredirect`; test server thật ở A3 sẽ xác nhận.
