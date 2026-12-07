# Codebase Summary

This document provides a high-level overview of the Noithatminhphuc codebase, summarizing its key components, technologies, and structure.

## Project Overview

Nội Thất Minh Phúc (https://www.noithatminhphuc.com) is an Astro 5 site for bàn ghế cafe Minh Phúc. Every page is prerendered except `/lien-he` (rendered on demand for its form endpoint) and three machine endpoints under `/api/` (rebuild and freshness). The product catalog is read at build time from Pancake POS or from the committed snapshot (see Catalog below), grouped into the models pinned in `src/lib/catalog/model-map.ts`, and checked by a guard so a failed build leaves the previous deployment live. The hard layer always runs: an empty or unknown catalog, a mapped model with nothing on sale, a missing or invalid field, a "từ" price below 10.000 đ, or an image outside the POS image host. A live POS error or a missing API key on a live build also fails the build; there is no fallback to the snapshot. The soft layer (on-sale variation count below 80% of baseline, or a model's "từ" price changing by more than 30%) runs only when there is a baseline, which `resolveSoftBaseline` does not provide for a snapshot source (`CATALOG_SOURCE=snapshot`).

Sanity.io was removed in PR #5 (`ph/bg-02-catalog-cutover`). There is no Sanity Studio, schema, client, or GROQ query in the repo.

## Core Technologies

- **Astro 5**: Site framework, with the `@astrojs/cloudflare` 12 adapter.
- **Pancake POS**: Catalog source at build time (`src/lib/catalog/`).
- **Tailwind CSS 4**: Styling via `@tailwindcss/vite`.
- **TypeScript**: Type checking (`astro check`).
- **Cloudflare Workers**: Production host (PR #12). The Worker name is `noithatminhphuc` (`wrangler.jsonc`).

## Codebase Structure

- `src/pages/`: Routes (`index`, `lien-he`, `bo-suu-tap`, `blog/index`, `san-pham/…`, `build-info.json`, `catalog-public.json`, `api/`).
- `src/components/`: UI components (`common/`, `home/`, `layout/`, `product/`).
- `src/layouts/`: `BaseLayout.astro`.
- `src/lib/catalog/`: POS client, snapshot, grouping, build guard, public URLs.
- `src/lib/rebuild/`: POS webhook, Deploy Hook trigger, rebuild and freshness cron jobs.
- `src/lib/seo/`: JSON-LD and site URL.
- `src/lib/lead-endpoint.ts`: Validates `FORMSPREE_ENDPOINT` for the contact form and the footer newsletter.
- `src/lib/navigation.ts`: Category menu from the catalog taxonomy (`CATEGORY_ORDER` in `src/lib/catalog/taxonomy.ts`). No CMS fetch.
- `src/data/`: Committed catalog snapshot (`catalog-snapshot.json`, public fields only).
- `src/styles/`: Global styles.
- `src/worker.ts`: Cloudflare Worker entry (adapter handler plus Cron Triggers).
- `public/`: `robots.txt`, `_headers`, `_redirects`, `images/logo.png`.

## Catalog

| Where | Source |
| :-- | :-- |
| Production (`DEPLOY_ENV=production`, or `VERCEL_ENV=production`) | live POS by default (`PANCAKE_POS_SHOP_API_KEY`, required), compared with the committed snapshot (and with live `/build-info.json` when it can be read); a POS error or missing key fails the build, with no snapshot fallback; `PUBLIC_SITE_URL` ignored |
| Dev, CI, preview | committed snapshot `src/data/catalog-snapshot.json` by default (no POS key). `CATALOG_SOURCE=live` is an explicit choice the code and tests support (for example a local mock); it requires the key. Do not put a production key on preview |
| Escape hatch | `CATALOG_SOURCE=snapshot` forces the snapshot (warned in production; no key; the soft variation-drop and price-jump checks do not run) |

Every build also publishes `/catalog-public.json` (the snapshot format) and `/build-info.json`. Details: README, sections "Catalog source" and "Rebuild and freshness". Environment variable names: `.env.example`.

## Pages

- `/` (`src/pages/index.astro`): Homepage, prerendered from the catalog. Sections: hero, `CategoryGridSection`, `FeaturedProductsSection`, `CtaSection`.
- `/lien-he` (`src/pages/lien-he.astro`): Contact page, rendered on demand. The form posts to `FORMSPREE_ENDPOINT` (see `docs/deployment-guide.md`).
- `/bo-suu-tap` (`src/pages/bo-suu-tap.astro`): Collections page listing the product categories from the catalog taxonomy.
- `/blog/` (`src/pages/blog/index.astro`): Placeholder (`noindex`). There is no `blog/[slug]` page on main; the page states that there are no posts yet.
- `/san-pham/` (`src/pages/san-pham/index.astro`): Hub listing every model, grouped by category.
- `/san-pham/[category]/` (`src/pages/san-pham/[category].astro`): Category listing.
- `/san-pham/[category]/[slug]/` (`src/pages/san-pham/[category]/[slug].astro`): Product detail for one model (POS images, "Giá từ" price, options). Stock and supplier codes are not shown.
- `POST /api/pos-webhook`, `GET /api/rebuild-cron`, `GET /api/freshness-cron`: rebuild and freshness endpoints (see README).

## Components (on main)

- `src/components/layout/Header.astro`, `Footer.astro`
- `src/components/common/Breadcrumb.astro`
- `src/components/home/CategoryGridSection.astro`, `FeaturedProductsSection.astro`, `CtaSection.astro`
- `src/components/product/ProductCard.astro`, `ProductImageGallery.astro`, `RelatedProducts.astro`

## SEO

- **Entity graph** (`src/lib/seo/json-ld-entity-graph.ts`, re-exported by `json-ld.ts`): stable `@id`s on the site origin. `#organization` (Organization: name, url, logo, email, description, telephone, `contactPoint`, `sameAs` = the official Facebook page from `src/config/site.ts`, areaServed Việt Nam; on the homepage and `/gioi-thieu/`), `#website` (WebSite, publisher → `#organization`, no SearchAction; homepage), `#workshop-hcm` / `#workshop-hn` (FurnitureStore, `parentOrganization` → `#organization`; homepage and `/lien-he/`), AboutPage on `/gioi-thieu/`. No address on the Organization, no opening hours, ratings, brand or stock anywhere.
- **Product**: a single `Offer` at the model's "từ" price, `category` (category name), `offers.seller` → `#organization`. No `AggregateOffer`, no availability, no brand, no return policy or shipping details (see comments in `src/lib/seo/json-ld.ts`).
- **BreadcrumbList** (`src/components/common/Breadcrumb.astro`).
- **Sitemap** (`astro.config.mjs`): weekly change frequency, priority 0.7. Pages with `noindex` are omitted. There is no `/studio` route to filter.
- **robots.txt** (`public/robots.txt`): allows all crawlers, disallows `/api/`, points to `/sitemap-index.xml`.
- **Analytics** (`src/layouts/BaseLayout.astro`): Google Analytics 4 via `PUBLIC_GA4_ID`; the tag is omitted when the variable is empty.
- Product and category thumbnails use `loading="lazy"` where those components set it.

## Deployment

The site runs as the Cloudflare Worker `noithatminhphuc`. See `docs/deployment-guide.md` and `docs/cloudflare-setup.md`.
