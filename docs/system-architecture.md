# System Architecture

## 1. Overview

The Noithatminhphuc site is an Astro 5 application. Almost every page is prerendered at build time from the product catalog. The catalog is read from Pancake POS on a production build, or from the committed snapshot in other environments. Sanity.io was removed in PR #5 and is not part of the architecture.

The production host is a Cloudflare Worker (`noithatminhphuc`, `@astrojs/cloudflare` 12, `wrangler.jsonc`, PR #12). Static files are served from `dist/`. The Worker (`dist/_worker.js`, entry `src/worker.ts`) renders `/lien-he` and `/api/*` and runs two Cron Triggers.

## 2. Architectural Diagram

```mermaid
graph TD
    User -->|Browser| CF[Cloudflare Worker noithatminhphuc]
    CF -->|static pages from dist/| Pages[Prerendered HTML]
    CF -->|on demand| Dynamic["/lien-he and /api/*"]
    CF -->|Cron Triggers| Scheduled[src/lib/platform/scheduled.ts]

    subgraph Build
        BuildJob[pnpm build]
        BuildJob -->|production: live POS| POS[Pancake POS]
        BuildJob -->|dev / CI / preview, or CATALOG_SOURCE=snapshot| Snapshot[src/data/catalog-snapshot.json]
        Guard[catalog guard in src/lib/catalog/]
        BuildJob --> Guard
        Guard -->|fail: previous deployment stays live| BuildJob
    end

    POSWebhook["POST /api/pos-webhook"] -->|products payload| Hook[Deploy Hook]
    RebuildCron["nightly rebuild cron"] --> Hook
    Hook --> BuildJob
    FreshnessCron["daily freshness cron"] -->|stale or unreadable /build-info.json| Telegram[Telegram alert]

    style POS fill:#bbf,stroke:#333,stroke-width:2px
    style CF fill:#bfb,stroke:#333,stroke-width:2px
```

## 3. Component Breakdown

### 3.1. Frontend (Astro)

- **Pages (`src/pages/*.astro`)**
    - `index.astro`: Homepage (prerendered from the catalog)
    - `lien-he.astro`: Contact page (on demand)
    - `bo-suu-tap.astro`: Collections / category grid
    - `blog/index.astro`: Blog placeholder (`noindex`; no post pages on main)
    - `san-pham/index.astro`: Product hub
    - `san-pham/[category].astro`: Category listing
    - `san-pham/[category]/[slug].astro`: Product detail
    - `catalog-public.json.ts`, `build-info.json.ts`: machine-readable build output
    - `api/pos-webhook.ts`, `api/rebuild-cron.ts`, `api/freshness-cron.ts`
- **Components (`src/components/**/*.astro`)**: `layout/` (Header, Footer), `common/` (Breadcrumb), `home/` (CategoryGridSection, FeaturedProductsSection, CtaSection), `product/` (ProductCard, ProductImageGallery, RelatedProducts).
- **Layouts (`src/layouts/BaseLayout.astro`)**.
- **Catalog (`src/lib/catalog/`)**: source selection, POS client, snapshot parse, model grouping (`model-map.ts`), build guard, public URLs.
- **Rebuild (`src/lib/rebuild/`)**: POS webhook handler, Deploy Hook trigger, cron jobs.
- **SEO (`src/lib/seo/`)**: JSON-LD and site URL.

### 3.2. Catalog source (Pancake POS)

There is no headless CMS in the repo. Product data is read at build time:

- Default in dev, CI, and preview: the committed snapshot `src/data/catalog-snapshot.json` (no POS key).
- Default in production (`DEPLOY_ENV=production` or `VERCEL_ENV=production`): live POS, `PANCAKE_POS_SHOP_API_KEY` required. Compared with the committed snapshot (and with live `/build-info.json` when it can be read). A POS error or a missing key fails the build; there is no fallback to the snapshot.
- `CATALOG_SOURCE=live` is an explicit choice the code and tests support (for example a local mock). It requires `PANCAKE_POS_SHOP_API_KEY`. Do not put a production key on preview.
- `CATALOG_SOURCE=snapshot` forces the snapshot (escape hatch, warned in production; no key required).

Variations are grouped into models pinned in `src/lib/catalog/model-map.ts`. The hard guard always runs (empty or unknown catalog, mapped model with nothing on sale, missing or invalid field, "từ" price below 10.000 đ, image outside the POS image host). Variation-drop (on-sale count below 80% of baseline) and price-jump (more than 30%) run only when the source is live: `resolveSoftBaseline` returns null for a snapshot source.

### 3.3. Rebuild and freshness

- `POST /api/pos-webhook` (header `x-pos-webhook-secret`): a Pancake POS `products` body calls the Deploy Hook so production rebuilds from `main`. Other bodies: 204.
- Cron Trigger `0 20 * * *` (03:00 VN): `runRebuildCron` also calls the Deploy Hook.
- Cron Trigger `0 0 * * *` (07:00 VN): `runFreshnessCron` reads live `/build-info.json` and may send a Telegram alert.
- `GET /api/rebuild-cron` and `GET /api/freshness-cron` remain for manual calls (Bearer `CRON_SECRET`). The Cron Triggers do not use that secret.

Details: README, section "Rebuild and freshness". Hook URL rules: `src/lib/rebuild/trigger.ts`.

## 4. Data Flow

1. **Catalog at build time**: the production build fetches variations from Pancake POS (or reads the snapshot when that source is selected), groups them into models, and runs the guard. On failure the build exits and the previous deployment stays live.
2. **Rendering**: Astro prerenders catalog pages to static HTML in `dist/`. `/lien-he` and `/api/*` are rendered on demand by the Worker.
3. **Deployment**: Workers Builds runs `pnpm build`, then `npx wrangler deploy`. The Worker serves static assets, the on-demand routes, and the cron jobs.
4. **Refresh**: a POS product change (webhook) or the nightly cron calls the Deploy Hook, which starts a new build from `main`.

## 5. Technologies Used

- **Astro 5** and `@astrojs/cloudflare` 12.
- **Pancake POS**: catalog at build time.
- **Tailwind CSS 4** (`@tailwindcss/vite`).
- **TypeScript**.
- **Cloudflare Workers** (`wrangler.jsonc`). `vercel.json` remains as the way back to Vercel (see `docs/cloudflare-setup.md` §6).
- **Formspree**: contact form and footer newsletter (`FORMSPREE_ENDPOINT`).
- **pnpm**: package manager (`pnpm-lock.yaml`).

## 6. Related docs

- `docs/codebase-summary.md`: pages, components, SEO.
- `docs/deployment-guide.md` and `docs/cloudflare-setup.md`: variables, hook, domains, rollback.
- README: catalog source, rebuild runbook, commands.
