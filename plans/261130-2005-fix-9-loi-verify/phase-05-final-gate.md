---
phase: 5
title: "Cổng cuối: prove sạch, build, docs"
status: completed
priority: P1
effort: "45m"
dependencies: [4]
---

# Phase 05: Cổng cuối

## Goal
Chứng minh toàn bộ bằng artifact: prove exit 0 với gate must-pass, `pnpm build` xanh (bắt buộc), không đụng `.cursor/`, docs dự án nêu đúng yêu cầu `FORMSPREE_ENDPOINT`.

## Files
- Modify (bắt buộc): `docs/deployment-guide.md` — thêm `FORMSPREE_ENDPOINT` (URL đầy đủ `https://formspree.io/f/<form-id>`, đặt cho môi trường Production/Preview trên Vercel rồi redeploy; thiếu/sai → form liên hệ khoá + newsletter ẩn toàn site). <!-- Red Team: env docs; Fable NB4 -->
- Modify (nếu đang mô tả sai): `docs/codebase-summary.md` (`src/lib/lead-endpoint.ts`, `src/lib/navigation.ts`, `/bo-suu-tap`, `/lien-he` SSR). Đọc trước khi sửa; không sửa `.cursor/**`.

## Tests (regression gate toàn plan — tất cả bắt buộc) <!-- Red Team: build gates mandatory -->
0. Tiền điều kiện: `ls -a | grep '^\.env'` chỉ ra `.env.example`; không có listener 4377/4378.
1. `pnpm run check` → 0 error.
2. `VERIFY_EVIDENCE_DIR=$E/final node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs prove` → exit **0**, `harnessCompleted=true`, 3 feature pass; gate jq (`plan.md`): must-pass/must-be-absent của phase 01–04 **và** luật "mọi id pass ở baseline còn có mặt và pass" (lệnh 4 trong `plan.md`); check `pass:false` duy nhất được phép: observation `home-third-party-requests`. Lưu snapshot CMS cùng run. <!-- Fable NB6 -->
3. `FORMSPREE_ENDPOINT=https://formspree.io/f/build-check-only pnpm build` → exit 0 (build không submit form, không gọi Formspree). Kiểm `.vercel/output/config.json`/`functions` có route `/lien-he` (SSR) và không có `.vercel/output/static/lien-he/index.html`.
4. `env -u FORMSPREE_ENDPOINT pnpm build` → exit 0 (thiếu endpoint không làm hỏng build). <!-- Red Team: operator env -->
5. Slug lạ/empty-state, chạy có dọn dẹp và không ghi vào thư mục skill: <!-- Red Team: evidence dir, trap, curl -L -->
   ```bash
   export VERIFY_EVIDENCE_DIR=$E/final-curl
   trap 'node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs cleanup' EXIT
   node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs launch
   curl -sL -o /dev/null -w '%{http_code} %{url_effective}\n' http://127.0.0.1:4377/san-pham/khong-ton-tai   # 404 .../404
   curl -sL http://127.0.0.1:4377/san-pham/ghe | grep -c 'name="robots" content="noindex"'                 # 1
   curl -s http://127.0.0.1:4377/lien-he | grep -o 'action="[^"]*"'                                         # mock URL
   ```
6. `git diff --stat origin/cursor/verify-skill-noithatminhphuc-d11f -- .cursor/` rỗng; `git status --ignored --short .cursor/` không có `runs/` mới (chỉ `.state/` do harness tự tạo/xoá); `git status` không có `.env*`; `grep -rn "formspree.io/f/" src` → 0 hit.
7. `grep -rn "TODO(cần anh cung cấp)" src` khớp danh sách "Cần anh cung cấp" trong `plan.md`.
8. Dọn `dist/` và `.vercel/output/` (gitignored) sinh từ bước 3–4; không xoá cả `.vercel/` (giữ `project.json` nếu sau này có link). <!-- Fable NB5 -->

`E=/Users/plateau/orca/verify-evidence/noithatminhphuc/fix-9-loi-verify`.

## Steps
1. Chạy 0–8; lưu log vào `$E/final/`.
2. Cập nhật docs.
3. Báo cáo: bảng 19 check baseline → trạng thái cuối, đường dẫn evidence, "Cần anh cung cấp", follow-up `/maintain-verification-skill` (Gotchas trong `.cursor/.../features/*.md` lỗi thời).

## Risk / Rollback
- `pnpm build` = `astro check && astro build`; không còn trang prerender nên build không cần Sanity [INFERENCE — bước 3–4 xác nhận]. Build fail → chặn, ghi nguyên văn lỗi, không che; prove xanh không thay được build vì prove chỉ chạy `astro dev` (không áp `vercel.json`, không chạy output Vercel).
- Runtime production (Vercel function đọc env, bỏ redirect) vẫn chưa kiểm chứng tới khi có preview deployment — ngoài phạm vi (không deploy).
