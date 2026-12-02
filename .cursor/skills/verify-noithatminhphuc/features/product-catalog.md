# Product catalog

A shopper browses `/san-pham` (the "Bàn ghế cafe" hub: every model with category tabs), opens a category page `/san-pham/<category>/`, opens a product page `/san-pham/<category>/<slug>/`, and from there can contact the shop. Featured models on the home page also open their product pages. The catalog is the committed POS snapshot grouped into 29 pinned models (`src/lib/catalog/model-map.ts`); names never carry supplier codes.

## Sub-features

- `catalog-index` (precondition): `/san-pham` returns 200 with at least 1 category tab and at least 1 product card.
- `catalog-category`: the first category tab opens its page, and the h1 equals the tab text.
- `catalog-category-real-products`: the names in `#product-grid h3` on that category page are exactly the titles the model map puts in the category, and `[data-product-count]` equals their number (Ghế cafe: 21).
- `catalog-product-from-category`: the first card in `#product-grid` opens a product page.
- `catalog-product-detail`: the first card on `/san-pham` opens its product page.
- `catalog-product-contact-cta`: the product page `Liên hệ đặt hàng` CTA opens `/lien-he`.
- `home-featured-product`: the first card in the home section `Sản phẩm yêu thích` opens a product page.
- `catalog-url-set`: the product links in `#product-grid` across the category pages (5, one still empty) are exactly the URLs `node scripts/catalog.mjs urls` prints (29).
- `catalog-no-supplier-codes`: the visible text of `/`, `/san-pham`, the 4 category pages that have products and the 29 product pages contains no `BQ`, `BTD`, `HL`, `PAK`, `Sao chép` or `caming` (with a self-test of the pattern).
- `no-pos-egress`: the mock recorded no request under `/pos` (the POS base URL the instance was given).
- `catalog-console`: no JS console errors during the journey.

Any of the journey steps above whose element is missing is recorded under the same id as a failed `precondition`.

## How to get to it (user POV)

- Header `Sản phẩm`, hero `Xem sản phẩm`, or the home `Xem tất cả` link lead to `/san-pham`.
- On `/san-pham`, use the category tabs (the `Tất cả` pill plus `Ghế cafe`, `Bàn cafe`, `Xe quầy cafe`, `Phụ kiện`) and the product cards.
- From the home page, use the category grid and the `Sản phẩm yêu thích` cards.

## Driving it with verify.mjs

Preconditions:

- The committed snapshot passes the catalog guard (launch fails otherwise). `node scripts/catalog.mjs urls` exits 0.

- **Run the whole feature.** Run `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs drive product-catalog`. Results go to `<run>/product-catalog/result.json`.
- **Index.** Run `page.goto('/san-pham')`. Category tabs are `main div.flex.flex-wrap a[href^="/san-pham/"]` and cards are `main div.grid > a[href^="/san-pham/"]`, both written to `catalog-index.json`. Proof is `01-san-pham-index.png`.
- **Category.** Click the first tab. Assert status 200, the path equals the tab href, and the h1 equals the tab text. Compare the `#product-grid h3` names and `[data-product-count]` with the model map. Proof is `02-category-page.png`.
- **Product from category.** Click `#product-grid a` (first). Assert 200 and that the URL is not `/404`. Proof is `03-product-from-category.png`.
- **Product from index.** Click the first index card. Assert 200 at the card href and a non-empty h1. Proof is `04-product-detail.png`.
- **Contact CTA.** On the product page, click `main` → `getByRole('link', { name: /Liên hệ/ })` and expect 200 `/lien-he`. Proof is `05-product-contact-cta.png`.
- **Home featured.** On `/`, in the section that has heading `Sản phẩm yêu thích`, click the first card. Expect a product page, not `/404`. Proof is `06-home-featured-product-click.png` and `home-featured.json`.
- **URL set.** Open every category page and collect `#product-grid a` hrefs. Proof is `catalog-url-set.json`.
- **Supplier codes.** Fetch the 35 pages, strip scripts, styles and tags, match the pattern. Proof is `catalog-supplier-scan.json`.
- **POS egress.** Read `http://127.0.0.1:4378/__requests`. Proof is `pos-egress.json`.

## Gotchas

- Category tabs and product links end with `/` (`/san-pham/ghe-cafe/`); the hub tab `Tất cả` is `/san-pham` and must not match the tab selector.
- An unknown category or product path is a plain 404 (pages are prerendered from the catalog); removed demo paths are 404 or 301 per `../ledger-dynamic-removed.json`.
- Product names and slugs are pinned in the model map, so the drive reads the expected titles from `src/lib/catalog/model-map.ts`; a POS rename cannot change a URL (the build fails instead).
- The product page CTA links `/lien-he?san-pham=<slug>`; the check compares the pathname only.
