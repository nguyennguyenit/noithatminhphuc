# Product catalog

A café owner browses `/san-pham` (`Bàn ghế cafe`, every product with quick filters by chair/table type), opens a category page `/san-pham/<category>` from the sidebar `Danh mục` list, opens a product detail page `/san-pham/<category>/<product>`, and from there asks for a quote or contacts the shop. Featured products on the home page (`Mẫu bán chạy`) also open their detail pages. All content comes live from Sanity; prices show as `Từ X đ` from the product's `price`.

## Sub-features

- `catalog-index` (precondition): `/san-pham` returns 200 with at least 1 category link in the sidebar and at least 1 product card from the CMS.
- `catalog-category`: the first sidebar category link opens its page, and the h1 equals the link text.
- `catalog-category-real-products` (observation): the category grid shows CMS products, not demo names.
- `catalog-product-from-category`: the first card in `#product-grid` of the first category page that has products opens a product detail page.
- `catalog-product-detail`: the first card on `/san-pham` opens its detail page.
- `catalog-product-contact-cta`: the detail page `Liên hệ` link opens `/lien-he`.
- `home-featured-product`: the first card in the home section `Mẫu bán chạy` opens a product detail page.
- `catalog-console`: no JS console errors during the journey.

## How to get to it (user POV)

- Header `Bàn ghế cafe`, hero `Xem mẫu bàn ghế`, or the home `Xem tất cả` link lead to `/san-pham/`.
- On `/san-pham`, use the `Lọc nhanh` chips, the sidebar `Danh mục` list, and the product cards (each with `Nhận báo giá`).
- From the home page, use the `Chọn theo loại` tiles and the `Mẫu bán chạy` cards.

## Driving it with verify.mjs

Preconditions:

- The Sanity dataset has at least one category with at least one product. At map time it had 1 category, `Bàn ghế ngoài trời` (`ban-ghe-ngoai-troi`, shown as `Bàn ghế cafe ngoài trời`), and 1 product. If it has none, `catalog-index` fails; record the reason and do not weaken the check.

- **Run the whole feature.** Run `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs drive product-catalog`. Results go to `<run>/product-catalog/result.json`.
- **Index.** Run `page.goto('/san-pham')`. Category links are `main aside[aria-label="Danh mục"] a[href^="/san-pham/"]:not([aria-current])` and cards are `main #product-grid [data-product-card] > a[href^="/san-pham/"]`, both written to `catalog-index.json`. Proof is `01-san-pham-index.png`.
- **Category.** Click the first category link. Assert status 200, the path equals the link href, and the h1 equals the link text. Read `[data-product-count]` and the `#product-grid h3` names. Proof is `02-category-page.png`.
- **Product from category.** If that category is still empty (a planned category), visit the next sidebar categories until one lists a product, then click `#product-grid a` (first). Assert 200 and that the URL is not `/404`. Proof is `03-product-from-category.png`.
- **Product from index.** Click the first index card. Assert 200 at the card href and a non-empty h1. Proof is `04-product-detail.png`.
- **Contact CTA.** On the detail page, click `main` → `getByRole('link', { name: /Liên hệ/ })` and expect 200 `/lien-he`. Proof is `05-product-contact-cta.png`.
- **Home featured.** On `/`, in the section that has heading `Mẫu bán chạy`, click the first card link. Expect a product detail page, not `/404`. Proof is `06-home-featured-product-click.png` and `home-featured.json`.

## Gotchas

- Planned categories (`ghe-cafe`, `ban-cafe`, `xe-quay-cafe`, `phu-kien`) render an empty `Danh mục đang được cập nhật` page until Sanity has them; that is why the product-from-category step looks for a category with products.
- Category pages take their h1 from the menu label in `src/config/site.ts` (e.g. `Bàn ghế cafe ngoài trời`), not the Sanity category name.
- An unknown slug answers 302 → `/404` → 404, not a direct 404. Follow redirects before judging a status.
- Product data is live CMS content. Product names and slugs can change between runs, so the drive discovers them from the page instead of hardcoding them.
