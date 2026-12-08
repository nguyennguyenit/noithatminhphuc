# Tech Stack - Nội Thất Minh Phúc

## Core Technologies

| Category | Technology | Version | Purpose |
|----------|------------|---------|---------|
| Framework | Astro | 5.x | Static site generation; `/lien-he` and `/api/*` on demand |
| Catalog | Pancake POS | — | Product catalog read at build time (`src/lib/catalog/`) |
| Forms | Formspree | — | Contact form and footer newsletter |
| Hosting | Cloudflare Workers | — | Worker `noithatminhphuc`, Workers Builds, Cron Triggers |
| Styling | Tailwind CSS | 4.x | Utility-first CSS (`@tailwindcss/vite`) |

Sanity.io was removed in PR #5. The site moved to Cloudflare Workers in PR #12. `vercel.json` remains as the way back to Vercel (`docs/cloudflare-setup.md` §6).

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│              Cloudflare Worker (noithatminhphuc)            │
│  static files from dist/  ·  /lien-he  ·  /api/*  ·  crons  │
├─────────────────────────────────────────────────────────────┤
│                    Astro 5 site                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   Pages     │  │ Components  │  │  Catalog (build)    │  │
│  │  - Home     │  │  - Header   │  │  - live POS (prod)  │  │
│  │  - Products │  │  - Footer   │  │  - snapshot (dev)   │  │
│  │  - Contact  │  │  - Cards    │  └─────────────────────┘  │
│  │  - Blog*    │  │  - Forms    │  * placeholder, no posts  │
│  └─────────────┘  └─────────────┘                           │
├─────────────────────────────────────────────────────────────┤
│              External services                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ Pancake POS │  │ Formspree   │  │ Deploy Hook         │  │
│  │ (catalog)   │  │ (forms)     │  │ (rebuild from main) │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

A POS `products` webhook or the nightly cron calls the Deploy Hook; the daily freshness cron may send a Telegram alert. See README, "Rebuild and freshness".

## Dependencies

Taken from `package.json` on main. There is no Sanity package.

### Production
- `astro` — web framework
- `@astrojs/cloudflare` — Cloudflare Workers adapter
- `@astrojs/sitemap` — sitemap generation
- `lucide-astro` — icons

### Development
- `typescript` — type safety
- `@astrojs/check` — type checking
- `@tailwindcss/vite`, `tailwindcss` — styling
- `wrangler` — Workers CLI
- `node-html-parser`, `schema-dts` — tests and JSON-LD types

Package manager: `pnpm` 12, pinned exactly by `packageManager` in `package.json` (CI and Cloudflare Workers Builds both use it); `pnpm-workspace.yaml` `allowBuilds` lists the dependencies allowed to run install scripts (`pnpm-lock.yaml`).

## SEO Features
- Sitemap XML auto-generation; `noindex` pages are omitted (`astro.config.mjs`)
- robots.txt (`public/robots.txt`; `/api/` disallowed)
- Schema.org structured data (Organization, Product with a single Offer, BreadcrumbList) in `src/lib/seo/json-ld.ts`
- Open Graph / Twitter Cards and a canonical URL in `src/layouts/BaseLayout.astro`

## Performance Targets
- LCP < 2.5s
- FID < 100ms
- CLS < 0.1
- Lighthouse score > 90

## Styling Approach
- **Design Style**: Scandinavian warm
- **Primary Font**: Be Vietnam Pro (Vietnamese support)
- **Colors**: Warm neutrals, wood tones, sage green accents
- **Spacing**: 8px base unit system
