# Codebase Summary

This document provides a high-level overview of the Noithatminhphuc codebase, summarizing its key components, technologies, and structure.

## Project Overview

Nội Thất Minh Phúc (https://www.noithatminhphuc.com) is an Astro 5 site for bàn ghế cafe Minh Phúc. Every page is prerendered except `/lien-he` (rendered on demand for its form endpoint) and three machine endpoints under `/api/` (rebuild and freshness). The product catalog is read from Pancake POS at build time, grouped into the models pinned in `src/lib/catalog/model-map.ts`, and checked by a guard: a POS error, an empty or unknown catalog, a price jump, or an outside image host fails the build, so the previous deployment stays live.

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
| Production (`DEPLOY_ENV=production`, or `VERCEL_ENV=production`) | live POS (`PANCAKE_POS_SHOP_API_KEY`, required), compared with the committed snapshot; `PUBLIC_SITE_URL` ignored |
| Dev, CI, preview | committed snapshot `src/data/catalog-snapshot.json` |
| Escape hatch | `CATALOG_SOURCE=snapshot` forces the snapshot (warned in production) |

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

- **Organization** (`src/lib/seo/json-ld.ts`, homepage): `name`, `url`, `logo`, `telephone`. The code does not add address or opening hours.
- **Product**: a single `Offer` at the model's "từ" price. No `AggregateOffer`, no availability, no brand (see comments in `src/lib/seo/json-ld.ts`).
- **BreadcrumbList** (`src/components/common/Breadcrumb.astro`).
- **Sitemap** (`astro.config.mjs`): weekly change frequency, priority 0.7. Pages with `noindex` are omitted. There is no `/studio` route to filter.
- **robots.txt** (`public/robots.txt`): allows all crawlers, disallows `/api/`, points to `/sitemap-index.xml`.
- **Analytics** (`src/layouts/BaseLayout.astro`): Google Analytics 4 via `PUBLIC_GA4_ID`; the tag is omitted when the variable is empty.
- Product and category thumbnails use `loading="lazy"` where those components set it.

## Deployment

The site runs as the Cloudflare Worker `noithatminhphuc`. See `docs/deployment-guide.md` and `docs/cloudflare-setup.md`.
