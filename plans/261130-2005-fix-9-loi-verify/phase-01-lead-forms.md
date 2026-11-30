---
phase: 1
title: "Lead forms: endpoint từ env, newsletter, khoảng trắng"
status: completed
priority: P1
effort: "1.5h"
dependencies: []
---

# Phase 01: Lead forms

## Goal
Form liên hệ và form newsletter footer gửi lead tới endpoint đọc từ `FORMSPREE_ENDPOINT` **lúc render** (một nguồn duy nhất); field bắt buộc chỉ có khoảng trắng bị chặn phía client.

## Lỗi / check
- Lỗi (1) → `contact-action-configured` (bug, đỏ ở baseline: `action="https://formspree.io/f/placeholder"`).
- Lỗi (2) → `newsletter-valid-submit` (bug, đỏ: landed `/?email=…`, 0 lead request).
- Thêm → `contact-whitespace-only` (observation, đỏ: 1 lead rỗng `{"name":"   ",…}` tới mock).

## Bằng chứng nguyên nhân
- `src/pages/lien-he.astro:83` `action="https://formspree.io/f/placeholder"`; `grep -rn FORMSPREE_ENDPOINT src` → 0 hit.
- `src/components/layout/Footer.astro` `<form class="space-y-3" data-formspree-placeholder="true">` không `action`/`method` → GET về trang hiện tại.
- `/lien-he` là trang **prerender duy nhất** (`astro.config.mjs` `output: 'static'`; mọi trang khác `prerender = false`). <!-- Red Team: env timing -->
- Astro 5.16 `node_modules/astro/dist/env/env-loader.js:14-29`: biến private `import.meta.env.X` chỉ được nối sang `process.env.X` khi key **có mặt lúc build**; vắng lúc build → `undefined` vĩnh viễn kể cả trang SSR; có lúc build → trang prerender bị "đóng băng" giá trị build, trang SSR đọc runtime → đổi env không redeploy sẽ chia lead sang 2 form. <!-- Red Team: env timing -->

## Quyết định: đọc endpoint lúc render, `/lien-he` chuyển SSR <!-- Red Team: env timing + Sanity build dependency -->
- `src/pages/lien-he.astro` thêm `export const prerender = false;` (giống mọi trang khác). Hệ quả: (a) endpoint đọc runtime ở cả `/lien-he` lẫn footer mọi trang — không còn tách lead; (b) build không còn trang prerender nào → phase 04 thêm fetch Sanity ở Header/Footer không tạo phụ thuộc build mới.
- `src/lib/lead-endpoint.ts` export hàm `getLeadEndpoint(): string | null`: đọc `import.meta.env.FORMSPREE_ENDPOINT` (Astro nối sang `process.env` lúc runtime trang SSR khi key có lúc build; dev/harness: `process.env` + `.env` qua `loadEnv(…, "")`). Không dùng `process.env` trực tiếp: repo không có `@types/node` (`node_modules/@types/` chỉ có react, react-dom) → `astro check` có thể lỗi. `trim()`, chỉ chấp nhận URL tuyệt đối `http:`/`https:` (`new URL(v)` + kiểm protocol; KHÔNG khoá host formspree.io vì harness dùng `http://127.0.0.1:4378/f/verify`); sai/rỗng → `null` + `console.warn` một lần mỗi process. <!-- Red Team: validate URL -->
- Vercel chỉ áp env mới cho deployment mới: đặt `FORMSPREE_ENDPOINT` cho môi trường Production (và Preview nếu dùng), đổi giá trị thì redeploy. Ghi vào docs phase 05. <!-- Fable NB4 -->

## Files
- Create: `src/lib/lead-endpoint.ts`.
- Modify: `src/pages/lien-he.astro` (`prerender = false`, action, trạng thái thiếu endpoint, script khoảng trắng, honeypot).
- Modify: `src/components/layout/Footer.astro` (chỉ khối form newsletter).
- Modify: `.env.example` (comment định dạng: URL đầy đủ `https://formspree.io/f/<form-id>`; đặt cho Production/Preview rồi redeploy). Không tạo/sửa `.env` thật. Không viết chuỗi `formspree.io/f/` trong `src/` (kể cả comment) — phase 05 grep chuỗi đó phải ra 0. <!-- Fable avoid -->

## Bất biến harness phải giữ (không phải "byte-identical") <!-- Red Team: drive contract -->
- `contact-valid-submit` chỉ so 5 key `name, phone, email, subject, message` (`drives/contact-lead-form.mjs:142`) → field ẩn thêm được. <!-- Fable NB9: line numbers -->
- `page.getByLabel('Email')` không scope (`:86,:91,:133`) → **không** thêm accessible name chứa "Email" ngoài `#contact-form` (không `aria-label`/`<label>` "Email…" cho ô newsletter).
- `page.locator('footer form')` phải khớp **đúng 1** form, placeholder `Email của bạn`, nút `Đăng ký` (`:160-162`); thiếu form → click timeout → exit 2.
- `form#contact-form`, label `Họ tên`/`Số điện thoại`/`Email`/`Chủ đề`/`Nội dung`, nút `Gửi tin nhắn`, option `bao-gia` giữ nguyên.

## Tests Before (red)
- Đã đỏ ở baseline `.../baseline/20261201-030350/contact-lead-form/result.json`: `contact-action-configured`, `newsletter-valid-submit`, `contact-whitespace-only`.

## Steps
1. `lead-endpoint.ts` như trên.
2. `lien-he.astro`: `prerender = false`; `const leadEndpoint = getLeadEndpoint()`; `action={leadEndpoint ?? undefined}` + `method="POST"`.
   - `leadEndpoint === null`: bọc control bằng `<fieldset disabled>` + dòng "Form tạm thời chưa nhận tin, vui lòng gọi hotline 0799 169 486". Không fallback URL.
   - Thêm `<input type="text" name="_gotcha" class="hidden" tabindex="-1" autocomplete="off" aria-hidden="true">` (honeypot Formspree, có ở mọi gói; Playwright không điền). Ngoài 9 lỗi được giao — nêu rõ trong báo cáo cook. <!-- Red Team: spam; Fable NB11 -->
   - Script client (B3, Fable): **một** listener sự kiện `input` gắn trên `#contact-form` (event delegation), áp cho mọi `input[required], textarea[required]` — gồm cả `textarea#message` (`src/pages/lien-he.astro:151-158`): `el.setCustomValidity(el.value.trim() ? '' : 'Vui lòng nhập nội dung, không chỉ khoảng trắng')`. Ghi chú trong code: chỉ là tiện ích UX, không phải validation phía server. <!-- Fable B3 -->
3. `Footer.astro` (newsletter): `leadEndpoint` từ `getLeadEndpoint()`; có → `<form method="POST" action={leadEndpoint}>` + hidden `subject="Đăng ký nhận tin (footer)"` (Formspree tài liệu hoá field `subject`, không `_subject`) + honeypot `_gotcha`; bỏ `data-formspree-placeholder`. `null` → không render form, thay bằng dòng hotline (không còn GET làm lộ email lên URL). Giữ placeholder/nút như bất biến. <!-- Fable NB2 -->
4. `.env.example` comment.

## Tests After (green)
- `pnpm run check` → 0 error.
- `env -u FORMSPREE_ENDPOINT pnpm build` → exit 0 (baseline build exit 0, `$E/baseline-build.log`); `.vercel/output/static/lien-he/index.html` **không còn** (đã SSR). Dọn `dist/`, `.vercel/output/`. <!-- Fable B1 -->
- `prove` (`phase-01`) + gate jq trong `plan.md`:
  - **must-pass-present**: `contact-action-configured`, `newsletter-valid-submit`, `contact-whitespace-only`, `contact-valid-submit`, `contact-invalid-empty`, `contact-invalid-email`, `newsletter-invalid-empty`, `no-real-lead-egress`, `contact-console`.
  - `severity` bug/precondition fail = **17**, đúng danh sách lỗi 3–9.
- `mock-requests.json`: lead newsletter có `email` + `subject`; `contact-action-configured.actual.action` = `http://127.0.0.1:4378/f/verify`.
- Acceptance bổ sung (B3) — check `contact-whitespace-only` điền khoảng trắng cả 3 field nên không phát hiện được bản sửa bỏ sót textarea: chạy một script Playwright tạm (ngoài repo, xoá sau khi chạy; import `playwright` từ thư mục skill chỉ để đọc, không sửa skill) trên instance `VERIFY_EVIDENCE_DIR=$E/phase-01-ws node …/verify.mjs launch` (có `trap '… cleanup' EXIT`): điền Họ tên + SĐT hợp lệ, Nội dung 3 dấu cách, bấm `Gửi tin nhắn` → `textarea#message` `validity.customError === true`, mock (`/__requests`) không nhận request mới. Lưu output vào `$E/phase-01/whitespace-textarea.json`. <!-- Fable B3 -->

## Regression gate
`pnpm run check` 0 error; prove exit 1 với đúng 17 fail (không fail mới, không check biến mất ngoài dự kiến).

## Risk / Rollback
- `/lien-he` thành SSR: thêm 1 lần render serverless mỗi lượt xem (giống mọi trang khác). Rollback: revert 4 file.
- Biến thiếu (hoặc sai định dạng) lúc build/runtime trên Vercel → form liên hệ khoá + newsletter ẩn **toàn site** (có hotline), không mất lead âm thầm. Ghi vào docs phase 05.
- Endpoint lộ trong HTML: vốn công khai (Formspree form id luôn nằm trong `action`); honeypot giảm spam; newsletter dùng chung quota với form liên hệ → câu hỏi mở về form Formspree riêng.
- Sau submit native POST, khách sang trang cảm ơn của Formspree (hành vi vốn có của form liên hệ; mock không phản ánh) → câu hỏi mở. <!-- Red Team: off-site redirect -->
