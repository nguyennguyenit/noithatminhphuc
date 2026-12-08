# Fable sau-plan — agent fable (COUNSEL), model anthropic/claude-fable-5-2:high, job FablePostPlan, 2026-12-01

**Model:** `anthropic/claude-fable-5-2` (theo ngữ cảnh phiên; tôi không tự đọc được thinking level, Main đối chiếu `cfg://modelRoles`). Tôi chỉ đọc repo, plan, brief, baseline prove và docs POS công khai; không sửa file repo, không gọi POS/Telegram.

## Verdict
- **Plan: GO-with-conditions.**
- **Cook đợt 1: GO-with-conditions.** Áp 7 điểm chặn C1–C7 (mục 5) vào phase 01–03 rồi cook. Cả 7 là sửa chữ trong plan, không cần anh quyết.

## 1. Sáu điều kiện trước-plan

| # | Điều kiện | Kết quả | Chỗ áp |
|---|---|---|---|
| 1 | `Offer` đơn | Đạt | `phase-05:16`, test `phase-05:27-28`, Q11 `defaults-and-approvals.md:19` |
| 2 | Ghi POS sau cờ tắt + cổng ghi thử; "kênh nhận tạm" | Đạt | `phase-08:18`, test `phase-08:41`, A6 `defaults:38`, `plan.md:20` |
| 3 | Sổ check cũ→mới; egress kiểm phía server | Đạt, còn 3 lỗ (mục 3) | `phase-06:17-37`, `phase-09:25-40`, `phase-09:36,48` |
| 4 | Danh sách cần anh gật | Đạt | A1 `:33`, Neon/region Q1 `:9` + A5 `:37`, pháp lý A12 `:44` + Q13 `:21`, newsletter Q7 `:15`, URL Q3 `:11`, gom Q2 `:10`, địa chỉ Q6 `:14`, đọc POS A3 `:35` |
| 5 | Đo đổi giá → live là điều kiện nghiệm thu cutover | **Đạt một phần** | Thứ tự đúng (`plan.md:42`, `phase-10:22-23`, Q15 `:23`), nhưng Success Criteria `plan.md:82-90` không có tiêu chí này và "không đạt" chưa định nghĩa |
| 6 | Cutover gỡ nội dung bịa | Đạt | `phase-04:30-31`, test dist `phase-04:38` |

## 2. Phạm vi so với #42 và brief
Không lệch phạm vi, không thiếu mục nào của §1–6 và "Roadmap phải bao". Các điểm khác chữ:

- **Offer đơn:** brief cho phép ("AggregateOffer hoặc Offer hợp lệ — plan chốt"). Không lệch.
- **Checkbox đồng ý:** có trong roadmap (`proposal…v2.md:63`) và Astra 4. Không thừa.
- **Rebuild thành đợt 3:** brief không quy định thứ tự; đây là cách duy nhất đo được trên live. Hệ quả: từ đợt 2 tới đợt 5 site live chỉ có Zalo/hotline, chưa có form mới.
- **Snapshot tên đã chuẩn hoá:** chặt hơn brief §4. Không lệch.
- **Bỏ newsletter:** #42 không nhắc. Đây là hệ quả của bỏ Formspree, vì newsletter dùng chung form Formspree (`Footer.astro:30,114`). Chấp nhận làm mặc định, anh xác nhận ở PR đợt 5.
- **Bốn chỗ khác chữ plan chưa nêu, cần ghi vào báo cáo:**
  - Telegram và POS chạy song song, không phải "Telegram trước rồi POS" (khớp "retry độc lập" của chính brief).
  - Phát `Organization` thay LocalBusiness tới khi có địa chỉ.
  - "Mã sản phẩm" trong tin Zalo là slug (`phase-02:61`), chưa có số Q.
  - p95 đo cục bộ trên mock, chưa phải trên preview (chờ A7).
- **Bề mặt công khai mới:** `/catalog-public.json` và `/build-info.json` (`phase-10:18`) không có trong brief. Nên thêm một dòng Q.

## 3. Sổ check: tôi đồng ý, kèm điều kiện
Đợt 1 không chạm `.cursor/**` (cổng `git diff --quiet`), nên phần này chỉ ràng buộc đợt 2 và đợt 5.

**Phase 06**

| Dòng | Ý kiến |
|---|---|
| Thay `home-load` `:21`, `header-dropdown-opens` `:24`, `hero-cta:Xem sản phẩm` `:26` | Đồng ý, tương đương. Nên neo `^Bàn ghế cafe$` cho hub vì H1 trang chủ cũng khớp regex |
| Giữ `:22-23`, `:27-28` | Đồng ý |
| Thay `header-dropdown:Ghế` `:25`, `catalog-category-real-products` `:30`, check có điều kiện `:32`, exit prove `:36` | Đồng ý, chặt hơn |
| Giữ `catalog-*` `:29` | Đồng ý nếu trang mới giữ đúng hook DOM (`#product-grid`, `[data-product-count]`, heading "Sản phẩm yêu thích"). Đổi selector thì phải thêm dòng "Thay" |
| Bỏ id động `:31` | Đồng ý, không phải nới. Sửa số: baseline thật có **18** id (12 blog + 6 san-pham), không phải 21. Mỗi URL trong ledger phải trả 404 hoặc 301 ở site mới |
| Thêm `:33-35` | Đồng ý |
| Hạ tầng `:39` | **Nới có chủ đích:** thu hẹp `LEAD_HOST_PATTERNS` và cho `content.pancake.vn`. Đồng ý nếu: đúng host đó, chỉ GET, chỉ ảnh; harness ghim key canary thay vì thừa hưởng env shell |

**Phase 09**

| Dòng | Ý kiến |
|---|---|
| Giữ `:28,30,37`; Thay `:29,31`; chặt hơn `:32-34,36`; Thêm `:38-40` | Đồng ý |
| Bỏ `newsletter-*` `:35` | **Dòng xoá thật duy nhất:** 2 check `bug` đang pass ở baseline. Đồng ý nếu ghi là "xoá có lý do" (không phải "thay"), và `forms-post-same-origin` fail khi có form nào không post `/api/lead` |

Drive `blog-to-lead` ở phase 11 là thêm thuần, đồng ý.

**Ba lỗ phải thêm dòng vào sổ:**
- `CRAWL_LIMIT = 40` và `depth < 2` (`home-navigation.mjs:11,199`): site mới có hơn 40 trang, nên 29 trang sản phẩm sẽ không được crawl. Đây là mất độ phủ ngầm; cần dòng "Thay (chặt hơn)" nâng giới hạn và độ sâu.
- `catalog-product-contact-cta` ở đợt 5: CTA thành dialog nhưng sổ phase 09 không có dòng nào cho check này.
- `VERIFY_SKIP_STATIC=1`: cổng phải đòi `staticCheck == "pass"`, không chấp nhận "not run".

## 4. Đợt 1 có cook được không
- **Đủ cụ thể.** Tôi chạy thử `normalizeName` trên TSV: 101 dòng ra 34 nhóm rồi 29 mẫu, chia 21/6/1/1, cả 29 giá "từ" khớp bảng `phase-02:27-57`, hàm idempotent.
- **Baseline xanh.** Prove trên `901cbe0c` (run `20261201-063417`): 3 feature pass, `staticCheck: "pass"`.
- **TypeScript ổn.** `erasableSyntaxOnly` chạy với TS 5.9.3 và `src` không có enum hay parameter property. Kiểu Node (`process`, `node:fs`) hiện chỉ có nhờ `astro.config.mjs` kéo theo qua vite, vì không có `@types/node` trực tiếp. Dùng được, nhưng nên giữ lib thuần và đặt IO ở `scripts/`.
- **Không có quyết định nào thiếu mặc định an toàn.** Đợt 1 không xuất bản gì, không gọi mạng, không chạm verify; Q2, Q3, Q4, Q5, Q17 đều sửa lại được trước khi slug lên live.

**Test dễ xanh giả:**
- `phase-01:40`: kiểm `CANARY-SENSITIVE` trên excerpt docs, nơi vốn không có canary.
- `phase-03:48`: `evil.test` không phân giải DNS nên exit 2 kể cả khi không có allowlist.
- `phase-03:49`: canary vắng mặt cũng xanh nếu key chưa hề được dùng.
- `phase-02:69`: xanh giả nếu giá kỳ vọng lấy từ chính `model-map.ts`.
- `phase-03:50`: hai lần chạy cùng thứ tự thì byte luôn giống nhau.
- `phase-01:39`: mock `/shops` theo shape đoán.
- Glob `tests/*.test.mjs` bỏ sót file đặt sai tên mà không báo lỗi.
- Prove xanh ở đợt 1 chỉ chứng minh không hồi quy; chốt chặn mới ở mức thư viện và CLI, chưa nằm trong `astro build`. Báo cáo phải ghi rõ vậy.

## 5. Điểm chặn và không chặn

**Chặn, sửa plan trước khi cook đợt 1:**
- **C1** `phase-03:64`: jq sai cấu trúc (`staticCheck` là chuỗi, step dùng `name`/`exitCode`, xem `verify.mjs:284`) nên luôn fail. Thay bằng `jq -e '.harnessCompleted and .staticCheck=="pass" and ([.features[]]|all(.=="pass"))'`.
- **C2** `phase-01:40`: chạy projection trên fixture TSV có canary; kiểm raw có canary (đối chứng dương); so đúng tập key whitelist. `is_removed` vắng thì coi là `false`.
- **C3** `phase-03:48`: dùng `http://0.0.0.0:<port mock>`, kiểm mã lỗi cấu hình riêng và mock nhận 0 request.
- **C4** `phase-03:49`: lần chạy thành công phải thấy mock nhận `api_key=KEY-CANARY-123`. Mọi lần spawn CLI đi qua một helper bắt buộc base URL loopback, để không bao giờ chạm POS thật.
- **C5** `phase-02:69`: 29 cặp slug→giá và số variation mỗi mẫu là hằng số viết trong file test. Mỗi phase ghi số test chạy được.
- **C6** `phase-01:18,39`: docs ghi `GET /shops` trả `{shops:[{id: số nguyên,…}]}` và ví dụ danh sách không có `currency`; `GET /shops/{id}` trả `shop.currency` nhưng cần quyền cấu hình shop. Ghim excerpt `/shops`, so `String(id)`, thử `/shops/{id}` rồi `/shops`; không có `currency` thì báo lỗi cấu hình, không mặc định VND.
- **C7** `phase-03:26`: snapshot chỉ chứa variation đang bán, bỏ 3 cờ và `productId`. Lý do: định dạng này sẽ công khai ở `/catalog-public.json`, không nên lộ tên và giá hàng đang ẩn hoặc khoá. Test byte-ổn định phải xáo thứ tự mock giữa hai lần.

**Không chặn đợt 1:**
- `phase-01:34`: chốt 1 lần gọi + 3 lần retry; sleep và timeout tiêm được để test không chờ thật.
- `phase-03:36`: đổi `model-missing` thành "mọi mẫu còn trong map phải có ít nhất 1 variation đang bán", và gỡ mẫu bằng PR xoá khỏi map kèm redirect. Nếu không, khi baseline là build-info live (`phase-10:19`) thì không PR nào gỡ được FAIL.
- Lệnh `urls`: chốt làm và test ở phase 03 hay 06.
- Chép TSV vào `tests/fixtures/pos/`, vì builder đang trỏ ra ngoài repo.
- Commit thư mục plan trong đợt 1 để `git status --porcelain` rỗng.
- **Đợt 2:** ba lỗ sổ check ở mục 3, và sửa số 21 thành 18.
- **Đợt 3:** thêm tiêu chí đo đổi giá vào `plan.md` Success Criteria. Nên định nghĩa "đạt" là có số đo thật từ 3 mẫu trở lên, cộng một lần POS lỗi mà bản cũ vẫn live. Webhook không bắn thì chuyển sang quét định kỳ; chỉ rollback khi giá sai hoặc build hỏng.
- **Đợt 5:** nút Zalo "luôn hiện" cần đặt ở layout và có check; `embedded-postgres` cần kiểm với chính sách build script của pnpm.
- Thêm Q cho "mã công khai = slug" và cho `/catalog-public.json`.

## Giả định
- `astro check` cư xử như lần thử `tsc` của tôi (cao). Sai thì thêm `@types/node` hoặc bỏ cờ `erasableSyntaxOnly`.
- Shop dùng `VND` (trung bình-cao, vì giá spike là số đồng hợp lý). Lần đọc A3 phải ghi lại `currency`.
- Anh giữ Q7 bỏ newsletter (trung bình). Đổi thì cần một loại lead chỉ có email, tức thêm phạm vi.

## Đã kiểm và suy luận
- **Đã kiểm:** toàn bộ plan và 11 phase; `verify.mjs`, `config.mjs`, ba drive; baseline `prove.json` cùng danh sách id; mô phỏng gom trên TSV; thử `tsc` với `erasableSyntaxOnly`; docs POS (`shop.md`, `overview.md`, `authentication.md`).
- **Suy luận:** hành vi thật của POS; C7 không ảnh hưởng chốt chặn (đọc thiết kế, chưa chạy); selector `catalog-*` còn khớp sau cutover.