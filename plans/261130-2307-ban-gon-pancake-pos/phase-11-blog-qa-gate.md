---
phase: 11
title: "Blog Markdown, cổng QA, nguồn theo bài"
status: pending
priority: P2
effort: "chưa ước"
dependencies: [9]
---

# Phase 11: Khung blog content collections, cổng QA CI, nguồn lead theo từng bài

## Goal
Bot SEO mở PR chỉ chứa `src/content/blog/*.md`; CI chặn bài sai chuẩn; lead/click từ bài mang `blog_slug`.

## Thiết kế
- `src/content.config.ts`: collection `blog` (glob loader `src/content/blog/*.md`), zod: `title`, `seoTitle?`, `description` (70–160 ký tự), `slug` (khớp tên file, kebab), `publishedAt`, `intent`, `sources: url[] ≥ 1`, `cover?`, `draft` (mặc định true), `relatedProducts: slug[]` (phải có trong map).
- `/blog`, `/blog/[slug]` prerender từ collection; draft không build, không vào sitemap; `BlogPosting` JSON-LD.
- Cổng QA `.github/workflows/site-ci.yml` (PR): `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm run check`, build snapshot, `pnpm test:dist`, `node scripts/content-qa.mjs`: frontmatter hợp lệ; ≥ 1 link nội bộ tới sản phẩm/danh mục tồn tại trong dist; không ảnh ngoài allowlist; bài có chữ số tiền/cam kết (`đ`, `bảo hành`, `miễn phí`, `%`) → nhãn `needs-owner` (Astra 3: trang có giá/cam kết luôn cần anh).
- PR bài chỉ được chạm `src/content/blog/**` + ảnh `public/blog/**`; chạm file khác → CI fail cho nhãn `content-bot`. **Không bật auto-merge** tới khi anh ký ủy quyền thành văn bản (Astra 3; câu D roadmap).
- Nguồn lead: first-touch `blog_slug` lấy từ landing path `/blog/<slug>` (phase 09 `source.ts`), không gắn UTM vào link nội bộ (UTM nội bộ ghi đè nguồn thật trong GA4).

## Files
Create: `src/content.config.ts`, `src/content/blog/.gitkeep`, `src/pages/blog/[slug].astro` (viết lại), `scripts/content-qa.mjs`, `.github/workflows/site-ci.yml`, `tests/content-qa.test.mjs`, `tests/fixtures/blog/{ok,bad-*}.md`. Modify: `src/pages/blog/index.astro`, harness: drive `blog-to-lead` (bài fixture → sản phẩm → lead có `blog_slug`).

## Tests Before
`content-qa` trên fixture: ok → 0; thiếu sources / description 50 ký tự / relatedProducts slug lạ / không link nội bộ → exit 1 kèm lý do; chứa giá → nhãn `needs-owner`. Dist: draft không có HTML, không trong sitemap. Harness `blog-to-lead` đỏ trước.

## Tests After
`pnpm test` 0; build 0; `pnpm test:dist` 0; prove 0 (`blog-to-lead` pass: Telegram mock + note POS mock chứa `blog_slug`).

## Risk
Bot SEO chưa được tạo (roadmap: không tạo bot tới khi anh chốt). Phase này chỉ dựng khung + cổng.
