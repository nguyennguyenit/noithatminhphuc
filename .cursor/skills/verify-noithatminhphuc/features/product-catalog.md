# Product catalog

A visitor can browse all products at `/san-pham`, open a category at `/san-pham/{category}`, and open a product at `/san-pham/{category}/{slug}` when Sanity has matching documents.

## Sub-features

- `catalog-list` renders `/san-pham` with heading `Tất cả sản phẩm`.
- `catalog-empty` shows `Chưa có sản phẩm` when the listing query returns no rows.
- `catalog-category` opens a category that exists in Sanity without a `/404` redirect.
- `catalog-detail` opens a product detail page with the product name as heading.

## How to get to it (user POV)

- Header `Sản phẩm`, home `Xem sản phẩm`, footer category links, home category grid, home featured cards.

## Driving it with verify-helpers

Preconditions:

- Doctor reported `USABLE`.
- Do not seed Sanity. If the dataset is empty, run the empty-state checks and report missing categories/products as unmet preconditions for `catalog-category` and `catalog-detail` — do not skip `catalog-list`.

- **Open listing.** From `/`, click `Sản phẩm` or `Xem sản phẩm`. Run a headed or Playwright session against `{VERIFY_BASE_URL}/san-pham`. Status 200, `h1` is `Tất cả sản phẩm`.
- **Empty vs populated.** If the grid has product cards, each card `href` should be `/san-pham/{categorySlug}/{slug}` (`ProductCard.astro`). If there are no cards, the empty copy `Chưa có sản phẩm` is visible. Either outcome is valid; a 500 is not.
- **Category.** Click a category chip that came from Sanity. `GET /san-pham/{slug}` must not redirect to `/404`. Header dropdown slugs `ghe`, `ban`, `tu`, `giuong`, `phu-kien` 404 when those documents are absent — record that, do not retarget to `/san-pham`.
- **Detail.** Click a `ProductCard` (not a home featured card). The detail route is `/san-pham/[category]/[slug]`. Missing products redirect to `/404`.
- **Proof.** Screenshot the listing and, when present, one category and one detail page. Record every 404 pathname. There is no `drive.mjs` feature id for this yet; use the home-and-nav internal-link crawl plus a manual Playwright session, then add a driver when `/maintain-verification-skill` is run.

## Gotchas

- Home featured cards omit `categorySlug` and hit the category route. That is a different bug from the listing cards.
- `[category].astro` and `[slug].astro` `Astro.redirect('/404')` when CMS lookup misses. There is no `src/pages/404.astro`, so the user sees Astro's default 404.
- Production `vercel.json` redirects `/san-pham` to `/san-pham/tat-ca`, which has no page. Local `astro dev` does not apply that redirect.
