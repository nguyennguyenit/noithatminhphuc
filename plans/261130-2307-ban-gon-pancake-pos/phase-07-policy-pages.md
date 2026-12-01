---
phase: 7
title: "Chính sách giao hàng + bảo hành"
status: pending
priority: P2
effort: "chưa ước"
dependencies: [4]
---

# Phase 07: Trang Chính sách giao hàng, Chính sách bảo hành

## Goal
Hai trang tĩnh chỉ gồm đúng 5 ý anh chốt (brief §6), không thêm ngưỡng "đơn lớn", phí ship, thời gian giao.

## Nội dung (nguyên văn đề xuất; anh soát chữ ở PR đợt 4)
`/chinh-sach-giao-hang`:
- Thanh toán khi nhận hàng (COD), không cần đặt cọc.
- Đơn lớn hoặc đặt mẫu, màu riêng thì cần đặt cọc.
- Khách được kiểm hàng rồi mới nhận.

`/chinh-sach-bao-hanh`:
- Bảo hành 1 năm: sản phẩm hỏng thì sửa.
- Hỏng trong 7 ngày kể từ lúc nhận hàng thì đổi sản phẩm mới.

## Files
Create: `src/pages/chinh-sach-giao-hang.astro`, `src/pages/chinh-sach-bao-hanh.astro` (2 trang `.astro` tĩnh, không collection — tránh đụng `src/content.config.ts` của đợt blog), `tests/dist/dist-policy.test.mjs`. Modify: `Footer.astro` (2 link), trang sản phẩm (1 dòng tóm tắt + link). <!-- Red Team: content.config conflict -->

## Tests Before
`dist-policy`: 2 trang tồn tại; chứa đủ 5 câu trên; phần nội dung chính không có chữ số nào ngoài `1` (năm) và `7` (ngày); không chứa `/miễn phí|phí giao|phí ship|ngày làm việc|giờ|km|triệu|%/i`; cả hai trong sitemap.

## Tests After
`pnpm test:dist` 0; prove 0 (crawl gặp 2 link mới → `link:*`/`crawl:*` mới phải pass).

## Risk
Câu chữ là cam kết pháp lý → PR riêng, anh duyệt chữ trước merge.
