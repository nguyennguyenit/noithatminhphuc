---
title: "Bản gọn noithatminhphuc.com: catalog Pancake POS, lead bền, roadmap SEO"
description: "Bỏ Sanity/Formspree; catalog tĩnh đọc Pancake POS lúc build có chốt chặn; lead /api/lead lưu bền rồi giao Telegram + POS; schema, sitemap, rebuild, blog."
status: in-progress
priority: P1
effort: "chưa ước (không bịa số)"
branch: ph/ban-gon-pancake-pos
tags: [feature, catalog, lead, seo, tdd, pancake-pos]
blockedBy: []
blocks: []
created: 2026-12-01
---

# Bản gọn noithatminhphuc.com (Pancake POS) + roadmap SEO/CRM

## Overview

Nguồn: brief `/Users/plateau/orca/verify-evidence/noithatminhphuc/research/brief-ban-gon-2026-12-01.md` (+ `-update1.md`), roadmap `proposal-seo-crm-2026-12-01-v2.md` (5 điều kiện Astra), spike `pos-spike-2026-12-01.md` + `pos-variations-2026-12-01.tsv` (101 variation), phạm vi anh chốt ở agent-dashboard#42. Nghiên cứu: `research/researcher-01-pancake-pos-api.md`, `research/researcher-02-vercel-seo-zalo.md`. Fable trước-plan: `reports/fable-pre-plan.md`.

Kiến trúc: Astro build **tĩnh toàn bộ**; catalog lấy từ POS lúc build (production) hoặc snapshot đã commit (dev/CI/preview); chỉ `/api/*` là function. Lead: lưu bền (Postgres) + mã tiếp nhận → trả OK → giao Telegram và POS độc lập (outbox, worker retry). Ghi POS sau cờ `LEAD_POS_WRITE` (mặc định tắt) tới khi qua cổng ghi thử.

```mermaid
flowchart LR
  POS[(Pancake POS)] -->|GET variations, build| B[catalog lib: fetch→whitelist→group→guard]
  S[snapshot JSON commit] -->|dev/CI/preview| B
  B -->|ok| D[dist tĩnh + sitemap + JSON-LD]
  B -->|fail| X[build FAIL, bản cũ giữ live]
  F[form Liên hệ đặt hàng] --> L[/api/lead/]
  L -->|INSERT trước khi trả OK| DB[(Postgres outbox)]
  DB --> T[Telegram] & P[POS customer+note]
  W[cron worker] --> DB
```

## Chuỗi branch / PR

Base chung: `cursor/verify-skill-noithatminhphuc-d11f` (PR #1 draft, đã chứa PR #2; HEAD `901cbe0c`). Mỗi đợt một branch, base = branch đợt trước (xếp chồng), tự đứng được (test/build/prove xanh trên chính nó). Khi PR #1 vào `main`: retarget PR đợt thấp nhất còn mở bằng `gh pr edit <n> --base main` (repo không tự retarget vì không xoá branch sau merge), merge bằng merge commit; các đợt trên giữ base cũ tới lượt.

| Đợt | Branch | Base | Phase | Tự đứng vì |
|---|---|---|---|---|
| 1 | `ph/ban-gon-pancake-pos` | `cursor/verify-skill-noithatminhphuc-d11f` | 01–03 | chỉ thêm thư viện + CLI + test, không đổi trang; prove giữ nguyên |
| 2 | `ph/bg-02-catalog-cutover` | đợt 1 | 04–06 | trang tĩnh từ snapshot, bỏ Sanity, SEO, sổ check verify |
| 3 | `ph/bg-03-rebuild` | đợt 2 | 10 | webhook/cron/độ tươi/đo đổi giá; không cần kho lead. Merge liền sau đợt 2, đo ngay trên live, không đạt → Instant Rollback |
| 4 | `ph/bg-04-chinh-sach` | đợt 3 | 07 | 2 trang chính sách (`.astro`), anh soát chữ riêng |
| 5 | `ph/bg-05-lead` | đợt 4 | 08–09 | lead bền + form + Zalo; POS write tắt mặc định |
| 6 | `ph/bg-06-blog` | đợt 5 | 11 | blog collections + cổng QA CI + nguồn lead theo bài |

## Phases

| # | Phase | Đợt | Status |
|---|---|---|---|
| 1 | [Đọc POS + whitelist](./phase-01-pos-client-whitelist.md) | 1 | Completed |
| 2 | [Gom mẫu, bảng map, danh mục](./phase-02-model-grouping-map.md) | 1 | Completed |
| 3 | [Chốt chặn build, nguồn catalog, CLI](./phase-03-build-guard-source-cli.md) | 1 | Completed |
| 4 | [Cutover trang tĩnh, bỏ Sanity](./phase-04-static-cutover-remove-sanity.md) | 2 | Completed |
| 5 | [SEO: sitemap, schema, validator, Lighthouse](./phase-05-seo-sitemap-schema.md) | 2 | Completed |
| 6 | [Bộ verify: sổ check cũ→mới](./phase-06-verify-suite-ledger.md) | 2 | Completed |
| 7 | [Chính sách giao hàng + bảo hành](./phase-07-policy-pages.md) | 4 | Pending |
| 8 | [Lead outbox bền: kho, Telegram, POS adapter](./phase-08-lead-outbox-adapters.md) | 5 | Pending |
| 9 | [/api/lead, form, cảm ơn, Zalo, nguồn lead](./phase-09-lead-api-form-zalo.md) | 5 | Pending |
| 10 | [Rebuild: webhook POS, cron, đo đổi giá](./phase-10-rebuild-webhook-cron.md) | 3 | Code xong (đợt 3); đo đổi giá → live: chưa đo (chờ A1, A2, A7, A8, A9, A11) |
| 11 | [Blog Markdown, cổng QA, nguồn theo bài](./phase-11-blog-qa-gate.md) | 6 | Pending |

## Lệnh prove chung

```bash
pnpm install --frozen-lockfile; (cd .cursor/skills/verify-noithatminhphuc && npm ci)   # nếu thiếu node_modules
pnpm test; echo test=$?            # node --test tests/*.test.mjs (unit) → 0
pnpm run check; echo check=$?      # astro check → 0
pnpm test:build; echo tbuild=$?    # từ đợt 2: build thật tuần tự (tests/build/) → 0
env -u PANCAKE_POS_SHOP_API_KEY pnpm build; echo build=$?   # → 0 (snapshot)
pnpm test:dist; echo tdist=$?      # từ đợt 2: đọc .vercel/output/static → 0; rồi dọn dist/ .vercel/output
VERIFY_EVIDENCE_DIR=/Users/plateau/orca/verify-evidence/noithatminhphuc/ban-gon/<đợt> \
  node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs prove; echo prove=$?   # → 0, và static-check trong prove.json pass
```

Cổng verify (từ đợt 2, chi tiết phase 06): 0 `bug`/`precondition` fail; id cố định pass ở baseline đợt 1 còn pass hoặc có dòng "Thay"; id động so với tập kỳ vọng (sitemap ∪ menu ∪ redirect), id vắng mặt phải nằm trong `ledger-dynamic-removed.json`. Không dùng tổng số check làm cổng.

## Mặc định đã chọn

Trà chốt plan theo #42 + mặc định an toàn (brief update1, 06:07). Đang áp trong plan; anh đổi thì sửa phase tương ứng trước khi cook đợt đó. Chi tiết, việc cần anh gật và chỗ khác chữ brief: [defaults-and-approvals.md](./defaults-and-approvals.md).

- Q1 kho lead Postgres Neon (Singapore, `sin1`) · Q2 gom 29 mẫu theo bảng phase 02, "từ X" = min · Q3 URL `/san-pham/` hub + 4 danh mục, nhóm con không thành URL · Q4 FAIL khi mẫu mất / < 80% variation / giá lệch > 30% hoặc < 10.000 đ / chưa map · Q5 production POS lỗi → FAIL, snapshot chỉ khi `CATALOG_SOURCE=snapshot`.
- Q6 ẩn địa chỉ/giờ chưa rõ nguồn, schema `Organization` · Q7 bỏ newsletter · Q8 chỉ `.com` · Q9 cầu dao dính 30/giờ, 100/ngày · Q10 xoá PII sau 90 ngày · Q11 `Offer` đơn · Q12 Zalo chép tin + mở chat · Q13 checkbox đồng ý.
- Q14 mốc snapshot cập nhật từ `/catalog-public.json` không key · Q15 thứ tự đợt 1→2→3 rebuild→4 chính sách→5 lead→6 blog · Q16 giữ Astro 5 · Q17 lọc `is_removed/is_hidden/is_locked`, không lọc `is_published` · Q18 không captcha · Q19 một key, chỉ Production · Q20 mã công khai = slug · Q21 `/catalog-public.json`, `/build-info.json` công khai.
- Tiền POS: không mặc định VND; lỗi cấu hình nếu API không trả `currency`, trừ khi đặt `PANCAKE_POS_CURRENCY` (A3 xác nhận).

## Success Criteria (toàn plan)

- `grep -rEi "sanity|formspree" src astro.config.mjs package.json` = 0; output tĩnh không có `noithatminhphuc.vn`, `cdn.sanity.io`, `\b(BQ|BTD|HL|PAK)\b`, `Sao chép`, `caming`, giá nhập/sỉ/tồn.
- Tập URL sản phẩm trong sitemap **bằng đúng** tập slug trong bảng map (29 mẫu ở snapshot hiện tại), `loc` dưới `https://www.noithatminhphuc.com`.
- Mỗi trang sản phẩm đúng 1 `Product` + `Offer` hợp lệ (test trên `dist`), giá JSON-LD = giá hiển thị = min retail của nhóm.
- POS lỗi/rỗng/thiếu field/tụt ngưỡng/variation chưa map → build exit ≠ 0 (test).
- Lead: kho lỗi → không trả OK; Telegram OK + POS sập → POS hồi → đúng 1 customer + 1 note; ghi rồi timeout → retry vẫn 1; p95 form→POS mock < 5 s (ghi rõ "đo trên mock").
- Lighthouse SEO = 1.0 trên live (sau deploy anh duyệt); trước đó ghi "chưa đo".
- Key canary không có trong `dist/`, log build, snapshot, response.
- Đổi giá → live (nghiệm thu đợt 3, ngay sau cutover): số đo thật ≥ 3 mẫu (phút, từ lúc lưu trên POS tới `data-price-from` mới trên live) + 1 lần POS lỗi mà bản cũ vẫn live. Webhook không bắn khi đổi giá → chuyển quét định kỳ (Pro); rollback chỉ khi giá sai hoặc build hỏng. Chưa đo = "chưa đo".

## Nguồn tiêu chí nghiệm thu đợt 1

Luật anh 06:49: agent cook không tự ra đề nghiệm thu. Mỗi tiêu chí đợt 1 lấy từ #42/brief nguyên văn hoặc từ Fable (COUNSEL). Tiêu chí agent/red-team soạn trước đó đã gửi Fable (`FablePostPlan`, cùng gói) và Fable ra đề lại: [reports/fable-acceptance-dot1.md](./reports/fable-acceptance-dot1.md) (A1–A12). Đợt 1 không thêm check prove mới.

| Tiêu chí | Nguồn |
|---|---|
| Đọc catalog từ `GET …/products/variations?page_size=100&page_number=N&api_key=` | brief §1 (#42) |
| Key chỉ server/build, không vào bundle, log, snapshot, commit | brief §1 (#42); bề mặt kiểm + đối chứng dương: Fable A5, C4 |
| Bỏ tiền tố/đuôi BQ/BTD/HL/PAK, "caming" → "Camping", giá "từ" = min retail, slug ghim trong bảng map có test | brief §2 (#42) |
| 29 mẫu, bảng gom, golden viết tay | Fable trước-plan §4 (bảng gom, 29 mẫu); Fable C5 (hằng số trong test) |
| Danh mục theo tên trong code; variation không map → build fail | brief §3 (#42) |
| POS lỗi/rỗng/thiếu field/tụt ngưỡng → FAIL; production đọc live, không rơi về snapshot; snapshot cho dev/CI, mốc so | brief §4 (#42) + Fable trước-plan §3 |
| Ngưỡng 80% variation, 30% giá, < 10.000 đ, `model-missing` theo map | Fable trước-plan §3; biên số nguyên: Fable A10; `model-missing`: Fable sau-plan (không chặn) |
| Snapshot whitelist: không giá nhập, giá sỉ, tồn kho, nhà cung cấp | brief §4 (#42); chỉ variation đang bán, byte-ổn định: Fable C7 |
| Projection whitelist, đối chứng dương canary | Fable C2 |
| Tiền tệ `VND`/`VND100`, không mặc định | Fable C6 |
| Phân trang nhất quán, đọc lại ≤ 3 lượt, trần 50 trang | Fable A1 |
| Retry 1+3, backoff 1/2/4 s, không retry 4xx / `success:false` / 429+109, `Retry-After` | Fable A2 |
| Không theo redirect (`redirect: 'manual'`) | Fable A3 |
| Base URL chỉ host chính thức hoặc loopback | Fable A4 (bảng); test CLI: Fable C3 |
| Exit code CLI 0/1/2, `--first-snapshot`, `snapshot --out` không ghi khi FAIL | Fable A6 |
| Mốc so khi nguồn snapshot (bỏ qua có ghi rõ / `--baseline` khác) | Fable A7 |
| Lọc đang bán + cờ lạ → `bad-field` | Fable A8 (Q17) |
| Nhãn/thứ tự lựa chọn, ảnh, không phụ thuộc thứ tự POS | Fable A9 |
| Cổng diff đợt 1 (danh sách cho phép, không đổi test cũ, không thêm dependency) | Fable A11 |
| Cổng prove đợt 1 (HEAD sạch, giống hệt baseline 62 check, `pnpm test` 0 fail/skip/todo, check, build) | Fable A12 + C1 |

## Nguồn tiêu chí nghiệm thu đợt 2

Luật anh 06:49: agent cook không tự ra đề nghiệm thu. Đề đợt 2 do Fable (COUNSEL) ra trước khi cook: [reports/fable-acceptance-dot2.md](./reports/fable-acceptance-dot2.md) (B1–B22). Snapshot thật thay A3: bản ghi đọc POS 01/12 06:01 (`/Users/plateau/orca/verify-evidence/noithatminhphuc/research/pos-public-variations-2026-12-01.json`, chép vào `tests/fixtures/pos/`, sha256 `54bc23d6…494a`, 101 variation, `VND`, ẩn/khoá/xoá 0/0/0) phát lại qua mock POS loopback với key giả rồi chạy CLI thật `scripts/catalog.mjs snapshot` (`tests/fixtures/pos/replay-public-variations.mjs`); không gọi POS thật, không có key thật.

| Tiêu chí | Nguồn |
|---|---|
| Trang tĩnh từ catalog, bỏ Sanity, domain www, gỡ nội dung bịa | brief §1–§3 (#42), Fable trước-plan §8; phép đo: Fable B9, B10, B21 |
| POS lỗi, rỗng, tên lạ, tụt ngưỡng thì build FAIL; production không rơi về snapshot | brief §4 (#42); phép đo ở mức build: Fable B12 |
| Key không lọt bundle, log, snapshot | brief §1 (#42); bề mặt và đối chứng: Fable B12, B19 |
| Snapshot thật thay A3 (phát lại bản ghi 01/12) | brief đợt 2 §3; phép đo: Fable B19 |
| Nhãn lựa chọn trên dữ liệu thật | Fable A9 (đợt 1), Fable B20 |
| `Product` và `Offer` đơn, `BreadcrumbList`, `Organization` | Q11, Q6, Fable trước-plan §5; phép đo: Fable B13, B14 |
| Escape `</script>`, canonical www, `site` | Red Team #16, #20; Fable B15, B16 |
| Sitemap bằng đúng tập slug map, robots | Astra 2, plan Success Criteria; Fable B17 |
| CSP chốt | Red Team #16; Fable B11 (thêm `https://www.googletagmanager.com` vào `img-src` theo docs Google) |
| Ảnh POS chỉ từ `https://content.pancake.vn/` (build FAIL nếu khác) | Fable B11 (ngã rẽ, mặc định) |
| Lighthouse SEO cục bộ, "chưa đo" cho live | phase 05; Fable B18 |
| Sổ check verify, 3 lỗ (crawl, 18 id động, contact/newsletter để đợt 5), cổng cố định và động | phase 06, Fable sau-plan §3; Fable B1–B7 |
| Test build và dist tách glob, chống xanh rỗng | Red Team #10; Fable B8 |
| Cổng diff, file đợt song song, prove cuối | brief đợt 2 §5–§8; Fable B21, B22 |

## Nguồn tiêu chí nghiệm thu đợt 3

Luật anh 06:49: agent cook không tự ra đề nghiệm thu. Đề đợt 3 do Fable (COUNSEL) ra trước khi cook: [reports/fable-acceptance-dot3.md](./reports/fable-acceptance-dot3.md) (D1–D21 + 10 phát hiện). 8 ngã rẽ áp mặc định Fable khuyên — **Phương Hoa chọn theo brief đợt 3 §2, chưa phải anh duyệt**: (1) 2 mục cron mỗi ngày (rebuild 20:00 UTC, độ tươi 00:00 UTC); (2) harness một dòng "Thay" ở `static-build`; (3) kiểm route API mức gọn (unit gọi module route + route trong `config.json`), không thêm feature prove; (4) webhook chỉ kích khi thân có hình `products` theo docs; (5) `build-info.json` thêm `schemaVersion`, `catalogSource`, `variationCount`; (6) sửa lỗ `tests/dist` bằng commit riêng đầu nhánh đợt 3 (cherry-pick lên PR #5: anh quyết); (7) Deploy Hook lỗi → 502; (8) giữ hằng số test đợt 2, PR snapshot tuần ghi rõ test sẽ đỏ.

| Tiêu chí | Nguồn |
|---|---|
| Webhook POS xác thực bằng header bí mật, luôn gọi hook, không chống dội | brief đợt 3 §2; phase 10; Red Team #12, #14; phép đo: Fable D3, D4 |
| Phân loại `products` theo hình dạng docs, fixture dựng theo docs | Fable D4 (phát hiện 3) |
| Deploy Hook: host cho phép, timeout, gọi lại, không lộ URL, lỗi hook | brief đợt 3 §2; phase 10; Fable D5 |
| Cron 24 giờ trong `vercel.json`, hợp lệ trên Hobby, ghi chú Pro | brief đợt 3 §4; phase 10; Fable D6 |
| Lịch quét độ tươi riêng mỗi ngày (mục cron thứ hai) | Fable D6 (phát hiện 5, ngã rẽ 1) |
| Quét độ tươi: ngưỡng 26 giờ, không đọc được thì báo | phase 10; Red Team #8; biên và bảng: Fable D7 |
| Cảnh báo Telegram, không lộ token | phase 10; A7; Fable D8 |
| `/catalog-public.json`: whitelist, trùng byte format snapshot | Q21; Q14; phase 03; Fable C7 (đợt 1); phép đo: Fable D9, D16 |
| `/build-info.json`: 7 khoá, hash, giá "từ" 29 mẫu | Q21; phase 10; ba khoá thêm: Fable D10 (phát hiện 4, ngã rẽ 5) |
| Mốc ngưỡng mềm từ `build-info` live; 404 hoặc lỗi thì về snapshot; không yếu hơn snapshot | phase 10; phase 03; Red Team #8; an toàn và bảng: Fable D11 |
| GitHub Action snapshot tuần không key, quyền tối thiểu, mở PR không merge | Q14; brief đợt 3 §2, §4; Red Team #13; Astra 3; phép đo: Fable D12, D13 |
| Script đo đổi giá → live, TDD với server giả | brief đợt 3 §2; phase 10; Fable D14 |
| Đo thật ≥ 3 mẫu và 1 lần build FAIL; trước đó ghi "chưa đo" | plan Success Criteria; Q15; Fable sau-plan §đợt 3; quy trình: Fable D15 |
| Khôi phục `tests/dist`, sửa `.gitignore`, chống xanh rỗng | Fable D1, D2 (phát hiện 1, 2); Red Team #10; Fable B8 (đợt 2) |
| `test:build` thêm 3 ca; secret runtime không vào output | brief §1 (#42); Fable B12 (đợt 2); Fable D16 |
| `test:dist` thêm file mới; sửa dòng 181 | Fable B9 (đợt 2, mục "đợt 3"); Fable D17 |
| Tài liệu, `.env.example`, runbook giá đổi trên 30% và rollback | phase 03 Risk; Q15; Fable D18 (phát hiện 6, 9) |
| Bộ verify: một dòng "Thay" ở `static-build`, không check id mới | brief đợt 3 §5; Fable D19 |
| Cổng diff đợt 3 | brief đợt 3 §4–§6; Fable D20 |
| Cổng prove cuối, so baseline đợt 2 (147 id) | brief đợt 3 §7; Fable D21 |

## Fable Review

### Trước-plan — 2026-12-01
Agent `fable` (COUNSEL), job `FablePrePlan`, model `anthropic/claude-fable-5-2:high` (khớp `cfg://modelRoles` COUNSEL `anthropic/claude-fable-5-2:high`). Verdict **GO-with-conditions**, 6 điều kiện (Offer đơn; ghi POS sau cờ + cổng; sổ check + egress server; danh sách gật; đo đổi giá là điều kiện cutover; gỡ nội dung bịa) — đã áp. Nguyên văn: [reports/fable-pre-plan.md](./reports/fable-pre-plan.md).

### Sau-plan — 2026-12-01
Agent `fable` (COUNSEL), job `FablePostPlan`, model `anthropic/claude-fable-5-2:high` (khớp). Verdict **plan: GO-with-conditions; cook đợt 1: GO-with-conditions**. Không lệch phạm vi #42. Đồng ý sổ check phase 06/09 có điều kiện (đã áp). Nguyên văn: [reports/fable-post-plan.md](./reports/fable-post-plan.md). Không cần vòng phản biện (chấp nhận hết).

| # | Điểm chặn (đợt 1) | Áp vào |
|---|---|---|
| C1 | jq cổng prove đúng cấu trúc (`staticCheck=="pass"`, mọi feature pass) | phase 03 |
| C2 | Projection test trên fixture có canary + đối chứng dương + tập key whitelist đúng; `is_removed` vắng = false | phase 01 |
| C3 | Test base URL dùng `0.0.0.0:<mock>` (tới được) + mã lỗi + mock 0 request | phase 03 |
| C4 | Đối chứng dương key canary tới mock; helper spawn CLI bắt buộc base loopback | phase 03 |
| C5 | Giá/số variation 29 mẫu là hằng số trong file test | phase 02 |
| C6 | `currency` từ `/shops/{id}` rồi `/shops`; không mặc định VND; `PANCAKE_POS_CURRENCY` tường minh | phase 01 |
| C7 | Snapshot chỉ variation đang bán, bỏ `productId` + cờ; test xáo thứ tự | phase 03 |

Không chặn đã áp: retry 1+3 có sleep tiêm; `model-missing` theo map; lệnh `urls` ở phase 03; chép TSV vào `tests/fixtures`; số id động 18; crawl limit; neo H1 hub; hook DOM; `content.pancake.vn` chỉ GET ảnh; newsletter "xoá có lý do"; dòng `catalog-product-contact-cta`; Zalo luôn hiện ở layout; tiêu chí đo đổi giá; Q20, Q21. Còn mở cho đợt 5: kiểm `embedded-postgres` với chính sách build script của pnpm 12.

### Đề nghiệm thu đợt 2 — 2026-12-01
Agent `fable` (COUNSEL), job `FableAcceptanceDot2`, model `anthropic/claude-fable-5-2` (task result; `cfg://modelRoles` COUNSEL = `anthropic/claude-fable-5-2:high`, khớp). Verdict **cook đợt 2: GO-with-conditions** (B1–B22 + 6 phát hiện). Nguyên văn: [reports/fable-acceptance-dot2.md](./reports/fable-acceptance-dot2.md). Không gọi Astra (brief đợt 2). 4 ngã rẽ đã áp mặc định Fable: nhãn cỡ `40x60` (bỏ tiền tố `Size`); ảnh ngoài `https://content.pancake.vn/` → build FAIL (`bad-field`); chưa thêm link footer tới trang chính sách (đợt 4 thêm khi gộp); redirect `statusCode: 301`.

### Đề nghiệm thu đợt 3 — 2026-12-01
Agent `fable` (COUNSEL), job `FableAcceptanceDot3`, model `anthropic/claude-fable-5-2:high` (task result; `cfg://modelRoles` COUNSEL = `anthropic/claude-fable-5-2:high`, khớp). Verdict **cook đợt 3: GO-with-conditions** (D1–D21 + 10 phát hiện). Nguyên văn: [reports/fable-acceptance-dot3.md](./reports/fable-acceptance-dot3.md). Không gọi Astra, không kongming (brief đợt 3). Phát hiện lớn nhất: `.gitignore` `dist/` nuốt `tests/dist/` nên PR #5 không có test dist (`pnpm test:dist` xanh rỗng) — sửa ở commit đầu nhánh `f456f701` (24/24 trên code đợt 2).

## Red Team Review

### Session — 2026-12-01
**Reviewers:** Assumption Destroyer, Failure Mode Analyst, Security Adversary, Scope & Complexity Critic (`code-reviewer`, chỉ đọc). **Findings:** 24 (gộp trùng còn 21): 20 accept, 1 accept một phần. Không reject (mọi finding có `file:line`).

| # | Finding | Sev | Xử lý | Áp vào |
|---|---|---|---|---|
| 1 | Đợt 1 không có snapshot làm mốc → guard/CLI không chạy được | High | Accept: `snapshot-fixture.json`, `--baseline` bắt buộc, `--first-snapshot`; `catalog:check` dời sang phase 04 | 03, 04 |
| 2 | Cổng `git diff cursor/...` lỗi rc=128 trông như rỗng | High | Accept: `git diff --quiet 901cbe0c...HEAD` + kiểm exit | 01, 03 |
| 3 | Shape POS: tên ở `product.name`, tiền theo `currency` | High | Accept: excerpt docs nguyên văn, `GET /shops` | 01, 02 |
| 4 | Thiếu `node_modules`; exit `prove` bỏ qua static-check; TS stripping | Med | Accept: bước 0 install, jq kiểm static-check, `erasableSyntaxOnly`; sửa exit ở phase 06 | 01, 03, 06 |
| 5 | Canary test không bắt `cause`/stack/redirect; build luôn không key | High | Accept: không giữ `cause`, `redirect:'error'`, `util.inspect`, build có canary | 01, 04 |
| 6 | `PANCAKE_POS_BASE_URL` nhận host bất kỳ; test kế thừa env shell | High | Accept: `resolvePosBaseUrl` allowlist, env tường minh | 01, 03, 09 |
| 7 | Snapshot không byte-ổn định (`fetchedAt`) → PR mỗi tuần | High | Accept: tách `meta.json`, clock tiêm | 03, 10 |
| 8 | Build FAIL không ai biết, mốc trôi, khoá deploy code | High | Accept: cảnh báo độ tươi, baseline từ `build-info` live, đường thoát `CATALOG_SOURCE=snapshot` | 03, 10 |
| 9 | Guard chỉ đếm tổng, lọt variation xô lệch trang | High | Accept: id duy nhất + đọc lại, `unstable-pagination` | 01 |
| 10 | Test dist trong glob `pnpm test`, song song build, sai đường dẫn | High | Accept: `tests/build` tuần tự bản sao tạm, `tests/dist` đọc `.vercel/output/static` | 04, 05, 07 |
| 11 | Lease chung 2 kênh, không token; mock nhất quán | High | Accept: `deliveries` từng kênh + `lease_token`, mock search trễ | 08 |
| 12 | Chống dội webhook nuốt lần đổi giá sau | High | Accept: luôn gọi hook (Deploy Hook tự huỷ trùng) | 10 |
| 13 | Key có quyền ghi lên GitHub Actions | High | Accept (theo Fable §3): snapshot = projection công khai, job đọc `/catalog-public.json` không key; bỏ A10 | 03, 10, defaults |
| 14 | Cron/webhook mở khi chưa đặt secret | High | Accept: `secret-auth.ts` (thiếu/ngắn → 503, so hash) | 09, 10 |
| 15 | Spam POS, PII giữ vô hạn, IP hash đảo được | High | Accept: cầu dao dính + trần ngày, HMAC IP, hạn từ `created_at`, `last_error_code`; Turnstile → Q18 (mặc định không) | 08, 09 |
| 16 | CSP mâu thuẫn, `unsafe-eval`, JSON-LD `</script>` | Med | Accept: CSP chốt ở phase 04, `jsonLd()` escape | 04, 05, 09 |
| 17 | Sổ check thiếu 21 id động trang demo; cổng tổng số lách được; H1 chủ chưa chốt | High | Accept: dòng "Bỏ" + `ledger-dynamic-removed.json`, cổng tách cố định/động, check có điều kiện fail khi thiếu phần tử | 04, 06 |
| 18 | "Đo đổi giá trước cutover" không đạt được với chuỗi đợt | High | Accept: đợt rebuild thành đợt 3 base đợt 2, không cần DB; đo ngay sau cutover + rollback | plan.md, 10, Q15 |
| 19 | Regex nội dung bịa phân biệt hoa thường, trượt câu thật | High | Accept: cờ `i`, mẫu rộng, test trên câu đang có | 04 |
| 20 | Lighthouse `/lien-he` SSR trên server tĩnh; `site` env lọt production | Med | Accept: đo `/lien-he` ở đợt lead; `PUBLIC_SITE_URL` chỉ khi không production | 05, 09 |
| 21 | PGlite không chứng minh race; Neon HTTP không transaction tương tác | High | Accept: câu lệnh nguyên tử, race test trên `embedded-postgres` | 08 |
| 22 | `@vercel/functions` không phải dep trực tiếp | Med | Accept | 09 |
| 23 | Policy dùng collection đụng `content.config.ts` đợt blog | Med | Accept: 2 trang `.astro` | 07 |

Sweep: phase 03 mốc fixture → phase 04 snapshot thật (A3) → phase 10 baseline live; `secret-auth.ts` tạo ở đợt đến trước (rebuild); CSP một bản (04); test dist/build tách glob ở mọi phase dùng `dist`.

<!-- slug: ban-gon-pancake-pos -->
