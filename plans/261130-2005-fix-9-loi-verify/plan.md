---
title: "Sửa 9 lỗi thật để site qua sạch verify-noithatminhphuc"
description: "Lead form đọc FORMSPREE_ENDPOINT, newsletter gửi lead, hết link/ảnh 404, link sản phẩm/danh mục đúng route, bỏ redirect hỏng trong vercel.json"
status: completed
priority: P1
effort: "4-6h"
tags: [bugfix, astro, sanity, lead-form, navigation, tdd]
created: 2026-11-30
---

# Sửa 9 lỗi thật để site qua sạch `verify-noithatminhphuc`

## Overview

Repo `nguyennguyenit/noithatminhphuc`, branch `ph/fix-9-loi-verify` (base `origin/cursor/verify-skill-noithatminhphuc-d11f`, head PR #1 `3b0653e`).
Nguồn lỗi + repro: body PR nháp #1. Bộ kiểm chứng: `.cursor/skills/verify-noithatminhphuc/` (KHÔNG đụng thư mục này).

Baseline (`/Users/plateau/orca/verify-evidence/noithatminhphuc/fix-9-loi-verify/baseline-summary.md`):
`prove` exit **1**, `harnessCompleted=true`, static-check pass, **19 check `bug` fail** (contact 2, home-navigation 16, product-catalog 1) + 2 observation (`contact-whitespace-only`, `home-third-party-requests`).
Run dir: `.../baseline/20261201-030350/`. (Lần chạy đầu exit 2 do pnpm 12 `ERR_PNPM_IGNORED_BUILDS` ở bước tự cài; log giữ ở `baseline-attempt1-exit2-pnpm-ignored-builds.log`.)

## Outcome / Acceptance (toàn plan)

- `prove` exit **0**: 3 feature `pass`; gate jq dưới đây xanh (must-pass-present đủ, must-be-absent vắng, 0 bug/precondition fail); `contact-whitespace-only` pass.
- `pnpm run check` 0 error; `pnpm build` exit 0 cả khi có và không có `FORMSPREE_ENDPOINT` (giá trị giả, không gọi Formspree).
- `git diff --stat origin/cursor/verify-skill-noithatminhphuc-d11f -- .cursor/` rỗng; không `runs/` mới trong thư mục skill.
- Không file `.env*` mới, không giá trị endpoint thật, không sản phẩm/nội dung bịa. Mọi chỗ thiếu nội dung thật có `TODO(cần anh cung cấp)`.
- `home-third-party-requests` (Vercel Insights bị egress policy chặn) giữ nguyên: observation, không phải lỗi site.

## Constraints / Non-goals

- Không sửa/nới/skip/xoá check; không chạm `.cursor/skills/verify-noithatminhphuc/**` (kể cả `features/*.md` Gotchas sẽ lỗi thời → "Follow-up ngoài phạm vi").
- Không gọi Formspree/CRM/Pancake thật; không merge, deploy, Vercel settings/env/secret; không đụng repo `noi-that-minh-phuc`.
- Không thêm test framework. "Test" của TDD = check của `prove` (đỏ ở baseline) + `pnpm run check` + `pnpm build`.
- Ngoài phạm vi (chỉ ghi nhận): `/images/og-image.jpg` mặc định trong `BaseLayout` 404 (meta og:image, không check nào bắt); `Astro.redirect('/404')` trả 302→404 thay vì 404; nút tìm kiếm không có hành vi; social link trỏ trang chủ facebook/zalo/instagram; `type="tel"` không pattern.

## Ánh xạ check fail → lỗi → phase

| # | Check fail (baseline) | Lỗi | Cách sửa (tóm tắt) | Phase |
|---|---|---|---|---|
| 1 | `contact-action-configured` | (1) | `/lien-he` chuyển SSR; `action` = `getLeadEndpoint()` (đọc `import.meta.env.FORMSPREE_ENDPOINT` lúc render, chỉ nhận URL http/https); thiếu → form khoá + hotline | 01 |
| 2 | `newsletter-valid-submit` | (2) | footer form `method=POST action={endpoint}` + hidden `subject`; thiếu endpoint → không render form | 01 |
| obs | `contact-whitespace-only` | (thêm) | script `setCustomValidity` khi field `required` chỉ có khoảng trắng (tiện ích UX) | 01 |
| 3 | `home-assets` | (3) | bỏ `<img>` trỏ file không tồn tại, giữ khung màu + `TODO(cần anh cung cấp)` | 02 |
| 4-5 | `link:/bo-suu-tap`, `header-click:Bộ sưu tập` | (4) | tạo `/bo-suu-tap` = danh sách category thật từ CMS (link bắt buộc giữ: drive hardcode `HEADER_NAV`) | 03 |
| 6 | `link:/gio-hang` | (6) | bỏ icon giỏ hàng (site không có giỏ hàng; badge "0" hardcode) | 03 |
| 7-10 | `link:/gioi-thieu`, `link:/cau-hoi-thuong-gap`, `link:/chinh-sach-bao-hanh`, `link:/chinh-sach-giao-hang` | (7) | bỏ link tới trang chưa có nội dung (trade-off phase 03; câu hỏi mở 2) | 03 |
| 11-15 | `link:/san-pham/{ghe,ban,tu,giuong,phu-kien}` | (5) | `src/lib/navigation.ts`: category CMS + chỉ `ghe` "Ghế" (nhãn bộ kiểm chứng ghim) → `/san-pham/ghe` 200 empty-state `noindex`; bỏ 4 link template Bàn/Tủ/Giường/Phụ kiện (không có trong brief, không có trên CMS — Fable B2; câu hỏi mở 5); bỏ sản phẩm demo | 04 |
| 16 | `header-dropdown:Ghế` | (5) | như trên | 04 |
| 17 | `link:/san-pham/ban-ghe-cnc` | (8) | `FEATURED_PRODUCTS` lấy `categorySlug`, href `/san-pham/<cat>/<slug>`; bỏ sản phẩm demo | 04 |
| 18 | `home-featured-product` | (8) | như trên | 04 |
| 19 | `prod-redirect:/san-pham` | (9) | xoá redirect `/san-pham → /san-pham/tat-ca` khỏi `vercel.json` (`/san-pham` đã là trang "Tất cả") | 04 |

bug/precondition fail kỳ vọng: baseline 19 → P01 17 → P02 16 → P03 9 → P04 0 → P05 0 (ở P04, 4 check `link:/san-pham/{ban,tu,giuong,phu-kien}` biến mất vì link bị bỏ, không phải pass). Mỗi phase còn có danh sách **must-pass-present** / **must-be-absent** riêng (trong file phase) vì vài check chỉ sinh khi tiền điều kiện đúng (`product-catalog.mjs:110` `if (fCards.length)`, `home-navigation.mjs:111` `if (dropVisible)`, crawl chỉ xếp link OK, `prod-redirect` chỉ cho redirect đang có) — đếm fail thôi không phân biệt "đã sửa" với "check biến mất". Thêm luật chung: mọi id pass ở baseline (50 id) phải còn có mặt và pass.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Lead forms: endpoint từ env, newsletter, khoảng trắng](./phase-01-lead-forms.md) | Completed |
| 2 | [Ảnh home 404](./phase-02-home-images.md) | Completed |
| 3 | [Link điều hướng tới trang không tồn tại](./phase-03-nav-pages.md) | Completed |
| 4 | [Link danh mục, sản phẩm nổi bật, redirect vercel.json](./phase-04-catalog-links.md) | Completed |
| 5 | [Cổng cuối: prove sạch, build, docs](./phase-05-final-gate.md) | Completed |

Phụ thuộc: tuần tự 01→05 (01, 03, 04 cùng sửa `Footer.astro`; 03, 04 cùng sửa `Header.astro`, `CategoryGridSection.astro`). Không chạy song song.

## Lệnh kiểm chứng chung (mỗi phase)

```bash
E=/Users/plateau/orca/verify-evidence/noithatminhphuc/fix-9-loi-verify; P=NN   # 01..04, final
pnpm run check
# build (Fable B1): baseline build trên cây chưa sửa exit 0 trong 15s — $E/baseline-build.log
env -u FORMSPREE_ENDPOINT pnpm build > $E/phase-$P-build.log 2>&1; echo "build_exit=$?"; rm -rf dist .vercel/output
# snapshot dữ liệu CMS sống (đọc public, giống dev server) để quy sai lệch về dữ liệu chứ không phải code
mkdir -p $E/phase-$P
for q in 'ALL_CATEGORIES:*[_type=="category"]{name,"slug":slug.current}' 'FEATURED:*[_type=="product" && isFeatured==true]{name,"slug":slug.current,"cat":category->slug.current}'; do
  curl -sG "https://pwmuz9sx.apicdn.sanity.io/v2024-01-01/data/query/production" --data-urlencode "query=${q#*:}" > "$E/phase-$P/cms-${q%%:*}.json"; done
VERIFY_EVIDENCE_DIR=$E/phase-$P node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs prove; echo "exit=$?"
R=$(ls -d $E/phase-$P/2*/ | tail -1)
# 1) bug/precondition fail (observation không tính)
jq -r '.checks[] | select(.pass==false and (.severity // "bug") != "observation") | .id' $R*/result.json
# 2) must-pass-present: in ra id THIẾU hoặc không pass (rỗng = xanh); MUST = danh sách trong file phase
jq -rn --argjson must "$MUST_JSON" '[inputs.checks[]] as $c | $must[] | select(. as $id | ($c | map(select(.id==$id and .pass)) | length) == 0)' $R*/result.json
# 3) must-be-absent: in ra id còn tồn tại (rỗng = xanh)
jq -rn --argjson absent "$ABSENT_JSON" '[inputs.checks[].id] as $ids | $absent[] | select(. as $id | $ids | index($id))' $R*/result.json
# 4) baseline-pass-retained: in ra id pass ở baseline nhưng thiếu/không pass bây giờ (rỗng = xanh)
B=$E/baseline/20261201-030350/
jq -rn --slurpfile base <(jq -s '[.[].checks[] | select(.pass) | .id]' $B*/result.json) '[inputs.checks[] | select(.pass) | .id] as $now | $base[0][] | select(. as $id | $now | index($id) | not)' $R*/result.json
```

Môi trường: pnpm 12.15 làm harness exit 2 khi phải tự `pnpm install` (ERR_PNPM_IGNORED_BUILDS esbuild/sharp). Worktree đã có `node_modules` nên harness bỏ qua bước install. Không sửa `package.json` (câu hỏi mở 4).

## Cần anh cung cấp

- Ảnh thật: `hero-living-room.jpg` (≈800×600, 4:3), `about-workshop.jpg` (≈600×450, 4:3) → `public/images/`, rồi khôi phục `<img>` theo `TODO`.
- Endpoint Formspree thật (`FORMSPREE_ENDPOINT`, URL đầy đủ) trên Vercel cho Production/Preview, rồi redeploy — anh tự đặt; plan không đọc/ghi env thật.
- Nội dung trang Giới thiệu, FAQ, Chính sách bảo hành, Chính sách giao hàng (nếu muốn khôi phục link).
- Danh mục thật trên CMS (brief: Bàn ghế ngoài trời, Bàn ghế trong nhà, Phụ kiện…) và sản phẩm. Coupling với bộ kiểm chứng: link menu "Ghế" → `/san-pham/ghe` phải tồn tại (drive ghim); không tạo category CMS tên đúng "Ghế" với slug khác `ghe`.
- Ý nghĩa "Bộ sưu tập" (plan dùng danh sách category CMS).

## Câu hỏi mở (validation dồn cho anh — trả lời trước khi cook phase tương ứng)

1. Phase 01: thiếu/sai `FORMSPREE_ENDPOINT` → khoá form + hotline (plan chọn; Fable đồng ý, thêm log lỗi phía server) hay làm build fail?
2. Phase 03: lỗi 7 — bỏ link (plan chọn; Fable đồng ý) hay tạo trang tối giản "đang cập nhật" + `noindex` + lọc sitemap?
3. Phase 03: giỏ hàng — bỏ icon (plan chọn; Fable đồng ý: brief chỉ có "Nút Liên hệ báo giá") hay trang `/gio-hang` hướng dẫn đặt qua hotline?
4. pnpm 12 strict builds: thêm `pnpm.onlyBuiltDependencies` (esbuild, sharp) vào `package.json` ở PR riêng? (Fable: PR riêng.)
5. Phase 04: chỉ `ghe` + category CMS (mặc định mới theo Fable B2) hay 5 danh mục template Ghế/Bàn/Tủ/Giường/Phụ kiện (chỉ khi anh xác nhận đó là danh mục thật)?
6. Newsletter dùng chung form Formspree với form liên hệ (phân biệt bằng `subject`) hay anh tạo form riêng + biến env riêng? (Fable: chung bây giờ; tách sau thì env mới phải fallback về `FORMSPREE_ENDPOINT` vì harness chỉ đặt biến đó.)
7. Sau khi gửi form (native POST), khách sang trang cảm ơn của Formspree (hành vi vốn có). Chấp nhận (Fable khuyến nghị), hay cần trang cảm ơn trên site (`_next` — chưa kiểm gói; AJAX phải sửa CSP `connect-src` trong `vercel.json`)?

## Red Team Review

### Session — 2026-12-01
**Reviewers:** Assumption Destroyer, Failure Mode Analyst, Security Adversary (`code-reviewer`, đọc plan + code, không chạy build)
**Findings:** 19 (trùng lặp gộp còn 14 ý): 15 accepted, 4 rejected/ghi nhận
**Severity breakdown:** 0 Critical, 6 High, 13 Medium

| # | Finding | Severity | Disposition | Applied To |
|---|---|---|---|---|
| 1 | `category?.name ?? planned.name` lỗi TS18048 → `astro check`/`pnpm build` fail (prove không thấy) | High | Accept | Phase 04 step 3 |
| 2 | Header/Footer fetch Sanity: `/lien-he` (prerender duy nhất) làm build phụ thuộc Sanity, menu đóng băng | High (×3) | Accept — `/lien-he` chuyển SSR + `.catch` fallback | Phase 01, 04, 05 |
| 3 | Gate chỉ đếm fail, không thấy check biến mất (`home-featured-product`, crawl) | High | Accept — must-pass-present/must-be-absent | plan.md, Phase 01–05 |
| 4 | "Tên CMS thắng" phá check `'Ghế'` exact; extension trace sai | High | Accept — nhãn dự kiến cố định | Phase 04 |
| 5 | Env private chỉ nối `process.env` khi key có lúc build; prerender đóng băng → chia lead | Med (×2) | Accept — SSR + docs Production/Preview + redeploy | Phase 01, 05 |
| 6 | `FORMSPREE_ENDPOINT` không validate/không docs → giá trị thiếu scheme post về site | Med | Accept — chỉ nhận URL http/https; docs bắt buộc | Phase 01, 05 |
| 7 | 3 query `ALL_CATEGORIES`/request | Med (×2) | Accept phần Header/Footer — nhớ promise theo request (`WeakMap<Request>`, đổi từ `Astro.locals` theo Fable NB7); query của trang giữ nguyên (ngoài phạm vi) | Phase 04 |
| 8 | Ràng buộc "byte-identical, không field ẩn" sai; thiếu bất biến thật (`getByLabel('Email')` không scope, đúng 1 `footer form`) | Med (×2) | Accept — liệt kê bất biến; thêm honeypot `_gotcha` | Phase 01 |
| 9 | Phase 05 bước launch thiếu `VERIFY_EVIDENCE_DIR`, không `trap cleanup`, curl không `-L` | Med (×2) | Accept | Phase 05 |
| 10 | Build test kế thừa env của shell | Med | Accept — `env -u`, kiểm `.env*` trước | Phase 05 |
| 11 | prove không chạy production; build gate phải bắt buộc | Med | Accept | Phase 05 |
| 12 | `/bo-suu-tap` phụ thuộc fallback `bo-suu-tap` mà phase 04 mới sửa; `noindex` prop sai thứ tự | Med | Accept — chuyển bỏ fallback sang phase 03; ghi chú prop | Phase 03 |
| 13 | 5 danh mục dự kiến nhiều hơn mức check cần | Med | Accept — mặc định đổi sang A' (chỉ `ghe`) sau Fable B2; câu hỏi mở 5 | Phase 04, plan.md |
| 14 | Dữ liệu CMS sống làm lệch số đếm | Med | Accept — snapshot CMS mỗi phase | plan.md |
| 15 | Newsletter POST native đưa khách sang Formspree | Med | Ghi nhận → câu hỏi mở 7 (hành vi vốn có của form liên hệ, không phải lỗi được giao) | Phase 01 |
| 16 | Spam/quota chung một form | Med | Accept honeypot; form riêng → câu hỏi mở 6 | Phase 01 |
| 17 | "Lọc khỏi sitemap" là no-op cho trang SSR | Med | ~~Accept~~ → **Sai**, Fable NB1 bác: `@astrojs/sitemap` đưa route SSR pathname tĩnh vào sitemap (build baseline có `/`, `/blog/`, `/lien-he/`, `/san-pham/`). Khôi phục bước lọc sitemap cho phương án A lỗi 7 | Phase 03 |
| 18 | `PUBLIC_GA4_ID` không phải tiền lệ cho biến private | Med | Accept — bỏ tiền lệ | Phase 01 |
| 19 | Dùng `astro:env` thay `import.meta.env` | Med | Reject — `/lien-he` SSR + Vercel chỉ áp env cho deployment mới nên `import.meta.env` đủ; `astro:env` cần sửa `astro.config.mjs` thêm schema, diff lớn hơn | — |

Whole-plan sweep: phase 01 (SSR `/lien-he`) là tiền đề cho phase 04 (không còn build-time Sanity) và phase 05 bước 3; must-pass phase N gồm must-pass phase < N; `noindex` prop: phase 03 (nếu chọn A cho lỗi 7) hoặc 04; số đếm 19→17→16→9→0 khớp drive (Assumptions reviewer xác nhận).

## Fable Review

### Session — 2026-12-01
**Agent:** `fable` (role `COUNSEL`), model resolve `anthropic/claude-fable-5-2:high` — khớp `cfg://modelRoles` `COUNSEL`. Effort mặc định.
**Verdict:** GO-with-conditions — 3 BLOCKING (đã áp), 11 NON-BLOCKING.

| # | Điểm | Loại | Xử lý | Applied To |
|---|---|---|---|---|
| B1 | Build chỉ chạy ở phase 05, chưa có build baseline | Blocking | Áp: chạy build baseline (exit 0, 15s, `$E/baseline-build.log`); build mỗi phase trong lệnh chung | plan.md, Phase 01, 04 |
| B2 | 5 danh mục là template, không có trong brief (`first-prompt:1,6`) → trái "không bịa category" | Blocking | Áp: mặc định A' chỉ `ghe` + CMS; gate phase 04 đổi | Phase 04, plan.md |
| B3 | Spec script khoảng trắng mơ hồ; check không bắt bản sửa bỏ sót textarea | Blocking | Áp: event delegation cho `input[required], textarea[required]` + acceptance riêng cho textarea | Phase 01 |
| NB1 | Claim sitemap sai | Non-blocking | Áp | Phase 03, Red Team #17 |
| NB2 | Dùng `subject` thay `_subject` | Non-blocking | Áp | Phase 01 |
| NB3 | Timeout cho fetch menu | Non-blocking | Áp (2.5s) | Phase 04 |
| NB4 | "Build + Runtime" không phải khái niệm Vercel | Non-blocking | Áp | Phase 01, 05, plan.md |
| NB5 | Chỉ xoá `dist`, `.vercel/output` | Non-blocking | Áp | Phase 05, plan.md |
| NB6 | Luật baseline-pass-retained | Non-blocking | Áp (lệnh 4, đã thử trên baseline: 0 thiếu / 50 id) | plan.md, Phase 05 |
| NB7 | `WeakMap<Request>` thay `App.Locals` | Non-blocking | Áp | Phase 04 |
| NB8 | Icon "chưa có ảnh" cho khung trống | Non-blocking | Áp | Phase 02 |
| NB9 | Số dòng drive lệch | Non-blocking | Áp | Phase 01 |
| NB10 | Nội dung demo khác đang live | Non-blocking | Ghi vào "Ngoài phạm vi" | plan.md |
| NB11 | Honeypot ngoài yêu cầu | Non-blocking | Giữ (2 dòng), báo rõ khi cook | Phase 01 |

## Follow-up ngoài phạm vi

- `features/contact-lead-form.md`, `features/home-navigation.md`, `features/product-catalog.md`, `SKILL.md` có Gotchas sẽ lỗi thời (ví dụ "`FORMSPREE_ENDPOINT` never read", "home featured cards build `/san-pham/<slug>`") → `/maintain-verification-skill` ở PR riêng.
- Kiểm chứng trên preview deployment Vercel (env runtime, bỏ redirect, CSP) — cần quyền deploy, không làm ở đây.
- Nội dung demo đang live, không thuộc 9 lỗi (Fable NB10): bài blog giả (`src/pages/blog/index.astro:23+`, `BlogPreviewSection.astro:17-40`); `blog/[slug].astro:29-39` trả "Bài viết mẫu" 200 cho mọi slug; câu "hơn 10 năm kinh nghiệm" (`AboutIntroSection.astro:36-38`) chưa xác minh.
- `pnpm.onlyBuiltDependencies` (esbuild, sharp) cho pnpm 12: việc riêng, không làm trong PR này (quyết định câu hỏi 4).

## Kết quả cook (2026-12-01)

Quyết định: chấp nhận toàn bộ mặc định cho câu hỏi 1–7, riêng câu 4 để việc riêng. Evidence: `/Users/plateau/orca/verify-evidence/noithatminhphuc/fix-9-loi-verify/phase-NN/` (script gate: `phase-check.sh` cùng thư mục).

| Phase | `pnpm run check` | build không env / có env | prove | bug/precondition fail | Gate jq |
|---|---|---|---|---|---|
| 01 | 0 lỗi | 0 / 0 | exit 1 | 17 | xanh; textarea chỉ khoảng trắng bị chặn (`phase-01/whitespace-textarea.json`) |
| 02 | 0 lỗi | 0 / 0 | exit 1 | 16 | xanh |
| 03 | 0 lỗi | 0 / 0 | exit 1 | 9 | xanh |
| 04 | 0 lỗi | 0 / 0 | exit 0 | 0 | xanh |
| 05 | — | — | — | — | slug lạ → 404; `/san-pham/ghe` 200 + noindex; `.cursor/` không diff; không còn `formspree.io/f/` trong `src/` (`phase-05/curl-checks.txt`) |

Từ phase 04, cổng 4377/4378 bị một harness khác chiếm (`/Users/plateau/pstack-trial/noithatminhphuc`, không thuộc phiên này) nên prove chạy với `VERIFY_PORT=4387 VERIFY_MOCK_PORT=4388`, đúng hướng dẫn của harness; không kill tiến trình lạ. Lần bị REFUSED giữ ở `phase-04-refused-port-busy/`.

<!-- slug: fix-9-loi-verify -->
