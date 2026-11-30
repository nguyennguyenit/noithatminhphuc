# Product catalog

A shopper browses `/san-pham` (all products with category tabs), opens a category page `/san-pham/<category>`, opens a product detail page `/san-pham/<category>/<product>`, and from there can contact the shop. Featured products on the home page should also open their detail pages. All content comes live from Sanity, and some sections fall back to hardcoded demo items.

## Sub-features

- `catalog-index` (precondition): `/san-pham` returns 200 with at least 1 category tab and at least 1 product card from the CMS.
- `catalog-category`: the first category tab opens its page, and the h1 equals the tab text.
- `catalog-category-real-products` (observation): the category grid shows CMS products, not the demo fallback (`Ghế Eames Classic`, …).
- `catalog-product-from-category`: the first card in `#product-grid` opens a product detail page.
- `catalog-product-detail`: the first card on `/san-pham` opens its detail page.
- `catalog-product-contact-cta`: the detail page `Liên hệ` CTA opens `/lien-he`.
- `home-featured-product`: the first card in the home section `Sản phẩm yêu thích` opens a product detail page.
- `catalog-console`: no JS console errors during the journey.

## How to get to it (user POV)

- Header `Sản phẩm`, hero `Xem sản phẩm`, or the home `Xem tất cả` link lead to `/san-pham`.
- On `/san-pham`, use the category tabs (the `Tất cả` pill plus one per CMS category) and the product cards.
- From the home page, use the category grid and the `Sản phẩm yêu thích` cards.

## Driving it with verify.mjs

Preconditions:

- The Sanity dataset has at least one category with at least one product. At map time it had 1 category, `Bàn ghế ngoài trời` (`ban-ghe-ngoai-troi`), and 1 product. If it has none, `catalog-index` fails; record the reason and do not weaken the check.

- **Run the whole feature.** Run `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs drive product-catalog`. Results go to `<run>/product-catalog/result.json`.
- **Index.** Run `page.goto('/san-pham')`. Category tabs are `main div.flex.flex-wrap a[href^="/san-pham/"]` and cards are `main div.grid > a[href^="/san-pham/"]`, both written to `catalog-index.json`. Proof is `01-san-pham-index.png`.
- **Category.** Click the first tab. Assert status 200, the path equals the tab href, and the h1 equals the tab text. Read `[data-product-count]` and the `#product-grid h3` names. Proof is `02-category-page.png`.
- **Product from category.** Click `#product-grid a` (first). Assert 200 and that the URL is not `/404`. Proof is `03-product-from-category.png`.
- **Product from index.** Click the first index card. Assert 200 at the card href and a non-empty h1. Proof is `04-product-detail.png`.
- **Contact CTA.** On the detail page, click `main` → `getByRole('link', { name: /Liên hệ/ })` and expect 200 `/lien-he`. Proof is `05-product-contact-cta.png`.
- **Home featured.** On `/`, in the section that has heading `Sản phẩm yêu thích`, click the first card. Expect a product detail page, not `/404`. Proof is `06-home-featured-product-click.png` and `home-featured.json`.

## Gotchas

- The home featured cards (`src/components/home/FeaturedProductsSection.astro`) build `/san-pham/<product-slug>` with no category segment. The `[category]` route treats that slug as a category and answers 302 → `/404`. The full product route is `/san-pham/<category>/<product>`.
- A category page with zero CMS products silently shows four demo products (from `src/pages/san-pham/[category].astro`). Their slugs do not exist in the CMS, so their detail links lead to 302 → `/404`. `catalog-category-real-products` records the demo names.
- An unknown slug answers 302 → `/404` → 404, not a direct 404. Follow redirects before judging a status.
- Product data is live CMS content. Product names and slugs can change between runs, so the drive discovers them from the page instead of hardcoding them.
