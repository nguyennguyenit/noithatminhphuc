# Product catalog

A café owner browses `/san-pham` (`Bàn ghế cafe`, every model with quick filters by type), opens a category page `/san-pham/<category>/` from the sidebar `Danh mục` list, opens a product page `/san-pham/<category>/<slug>/`, and from there asks for a quote or contacts the shop. The home page models (`Mẫu bàn ghế cafe`) also open their product pages. The catalog is the committed POS snapshot grouped into the pinned models of `src/lib/catalog/model-map.ts`; prices show as `Từ X đ` from each model's lowest price, and names never carry supplier codes.

## Sub-features

- `catalog-index` (precondition): `/san-pham` returns 200 with at least 1 category link in the sidebar and at least 1 product card.
- `catalog-category`: the first sidebar category link whose category has models in the model map opens its page, and the h1 is that category's heading from `src/lib/seo/titles.ts` (`/san-pham/ghe-cafe/` → `Mẫu ghế cafe cho quán, có giá từng mẫu`; no such link fails the check).
- `catalog-category-real-products`: the names in `#product-grid h3` on that category page are exactly the titles the model map puts in the category, and `[data-product-count]` equals their number.
- `catalog-product-from-category`: the first card in `#product-grid` of the first category page that has products opens a product page.
- `catalog-product-detail`: the first card on `/san-pham` opens its product page.
- `catalog-product-contact-cta`: the product page text link `Liên hệ` opens `/lien-he/`.
- `home-featured-product`: the first card in the home section `Mẫu bàn ghế cafe` opens a product page.
- `catalog-url-set`: the product links in `#product-grid` across the category pages are exactly the URLs `node scripts/catalog.mjs urls` prints.
- `catalog-no-supplier-codes`: the visible text of `/`, `/san-pham`, the category pages that have products and every product page contains no `BQ`, `BTD`, `HL`, `PAK`, `Sao chép` or `caming` (with a self-test of the pattern).
- `no-pos-egress`: the mock recorded no request under `/pos` (the POS base URL the instance was given).
- `catalog-console`: no JS console errors during the journey.

Any of the journey steps above whose element is missing is recorded under the same id as a failed `precondition`.

## How to get to it (user POV)

- Header `Bàn ghế cafe`, hero `Xem mẫu bàn ghế`, or the home `Xem tất cả` link lead to `/san-pham/`.
- On `/san-pham`, use the `Lọc nhanh` chips, the sidebar `Danh mục` list, and the product cards (each with `Nhận báo giá`).
- From the home page, use the `Chọn theo loại` tiles and the `Mẫu bàn ghế cafe` cards.

## Driving it with verify.mjs

Preconditions:

- The committed snapshot passes the catalog guard (launch fails otherwise). `node scripts/catalog.mjs urls` exits 0.

- **Run the whole feature.** Run `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs drive product-catalog`. Results go to `<run>/product-catalog/result.json`.
- **Index.** Run `page.goto('/san-pham')`. Category links are `main aside[aria-label="Danh mục"] a[href^="/san-pham/"]:not([aria-current])` and cards are `main #product-grid [data-product-card] > a[href^="/san-pham/"]`, both written to `catalog-index.json`. Proof is `01-san-pham-index.png`.
- **Category.** Click the first category link whose category has models in `src/lib/catalog/model-map.ts`. Assert status 200, the path equals the link href, and the h1 is `categoryHeading` of the category in the link href (`src/lib/seo/titles.ts`). Compare the `#product-grid h3` names and `[data-product-count]` with the model map. Proof is `02-category-page.png`.
- **Product from category.** On that category page, click `#product-grid a` (first). Assert 200 and that the URL is not `/404`. Proof is `03-product-from-category.png`.
- **Product from index.** Click the first index card. Assert 200 at the card href and a non-empty h1. Proof is `04-product-detail.png`.
- **Contact CTA.** On the product page, click `main` → `getByRole('link', { name: /Liên hệ/ })` and expect 200 `/lien-he`. Proof is `05-product-contact-cta.png`.
- **Home featured.** On `/`, in the section that has heading `Mẫu bàn ghế cafe`, click the first card link. Expect a product page, not `/404`. Proof is `06-home-featured-product-click.png` and `home-featured.json`.
- **URL set.** Open every category page and collect `#product-grid a` hrefs. Proof is `catalog-url-set.json`.
- **Supplier codes.** Fetch the catalog pages, strip scripts, styles and tags, match the pattern. Proof is `catalog-supplier-scan.json`.
- **POS egress.** Read `http://127.0.0.1:4378/__requests`. Proof is `pos-egress.json`.

## Gotchas

- Category links and product links end with `/` (`/san-pham/ghe-cafe/`); on `/san-pham` the hub link carries `aria-current` and is excluded from the category list.
- A category with no model (none today; the outdoor category was removed) renders `[data-empty-category]` with `noindex,follow`; the category checks pick a category with models.
- An unknown category or product path is a plain 404 (pages are prerendered from the catalog); removed demo paths are 404 or 301 per `../ledger-dynamic-removed.json`.
- Product names and slugs are pinned in the model map, so the drive reads the expected titles from `src/lib/catalog/model-map.ts`; a POS rename cannot change a URL (the build fails instead).
- The product page `Liên hệ` link is `/lien-he?san-pham=<slug>`; the check compares the pathname only.
