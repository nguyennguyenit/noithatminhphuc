---
phase: 2
title: "Ảnh home 404"
status: completed
priority: P1
effort: "20m"
dependencies: [1]
---

# Phase 02: Ảnh home 404

## Goal
Home không còn tải asset cùng origin bị 404, không thêm ảnh giả.

## Lỗi / check
- Lỗi (3) → `home-assets` (bug, đỏ: `404 /images/hero-living-room.jpg`, `404 /images/about-workshop.jpg`).

## Bằng chứng
- `src/pages/index.astro:109` `src="/images/hero-living-room.jpg"`; `src/components/home/AboutIntroSection.astro:12` `src="/images/about-workshop.jpg"`; `public/images/` chỉ có `logo.png`.

## Phương án
| | A. Bỏ `<img>`, giữ khung màu (chọn) | B. Commit ảnh placeholder (jpg trơn) |
|---|---|---|
| Nội dung giả | Không | Ảnh giả lên production |
| Diff | 2 file text | +2 binary, phải xoá khi có ảnh thật |
| UI | Khung `aspect-[4/3]` nền `bg-oak-200` trống | Khung có ảnh trơn — gần như A |
| Khôi phục | Bỏ comment `<img>` + thả file | Ghi đè file |

## Files
- Modify: `src/pages/index.astro` (khối Hero Image), `src/components/home/AboutIntroSection.astro` (khối Image).

## Tests Before (red)
- `home-assets` đỏ trong prove `phase-01`.

## Refactor / Steps
1. Thay `<img>` bằng comment Astro `{/* TODO(cần anh cung cấp): ảnh public/images/hero-living-room.jpg 800×600 — thêm file rồi khôi phục <img src="/images/hero-living-room.jpg" alt="Phòng khách phong cách Bắc Âu" width="800" height="600" loading="eager"> */}`; giữ khung `aspect-[4/3] … bg-oak-200`.
2. Tương tự cho `about-workshop.jpg` (600×450, `loading="lazy"`); thêm `bg-oak-200` vào khung About để không trắng trơn.
3. Trong cả 2 khung, đặt icon "chưa có ảnh" sẵn có (SVG ở `src/components/product/ProductCard.astro:46-50`, cùng class `text-charcoal-800/30`) để khung trống nhìn có chủ đích; không thêm text tiếng Việt giả nội dung. <!-- Fable NB8 -->

## Tests After (green)
- `pnpm run check` 0 error; prove `phase-02` + gate jq (`plan.md`): **must-pass-present** `home-assets`, `home-load`, `home-console` + must-pass phase 01; bug/precondition fail = **16**.

## Regression gate
prove exit 1 với đúng 16 fail còn lại (toàn lỗi 4–9).

## Risk / Rollback
Hero trống trải về mặt thị giác cho tới khi có ảnh thật (đã liệt kê "Cần anh cung cấp"). Rollback: revert 2 file.
