# Code Standards and Implementation Guidelines

## 1. Codebase Structure Documentation

The project follows a modular and component-based structure, leveraging Astro's capabilities for efficient development and maintainability.

```
/src
├── components/              # Reusable Astro components
│   ├── common/              # Shared UI (e.g. Breadcrumb)
│   ├── home/                # Homepage sections
│   ├── layout/              # Header, Footer
│   └── product/             # Product cards, gallery, related products
├── data/                    # Committed catalog snapshot (public fields only)
├── layouts/                 # BaseLayout
├── lib/
│   ├── catalog/             # POS client, snapshot, grouping, build guard
│   ├── rebuild/             # POS webhook, Deploy Hook, cron jobs
│   ├── seo/                 # JSON-LD and site URL
│   ├── lead-endpoint.ts     # FORMSPREE_ENDPOINT validation
│   └── navigation.ts        # Category menu from the catalog taxonomy
├── pages/                   # Astro routes
│   ├── api/                 # pos-webhook, rebuild-cron, freshness-cron
│   ├── blog/                # Placeholder listing (no [slug] on main)
│   ├── san-pham/            # Product hub, category, and detail pages
│   ├── index.astro          # Homepage
│   ├── lien-he.astro        # Contact page (on demand)
│   └── bo-suu-tap.astro     # Collections
├── styles/                  # Global styles, Tailwind CSS
└── worker.ts                # Cloudflare Worker entry
```

### 1.1 Clear Architectural Patterns
- **Astro Components**: Use `.astro` files for UI components, leveraging Astro's partial hydration for performance.
- **Catalog at build time**: Product data is loaded in `src/lib/catalog/` from Pancake POS (production) or the committed snapshot (dev, CI, preview). Pages call `getBuiltCatalog()`. There is no Sanity client, schema, or GROQ query in the repo (removed in PR #5).
- **Modularity**: Components are designed to be small, single-purpose, and reusable.

## 2. Error Handling Patterns and Best Practices

- **Catalog load and guard**: The hard layer always fails the build on an empty or unknown catalog, a mapped model with nothing on sale, a missing or invalid field, a "từ" price below 10.000 đ, or an image outside the POS image host (`src/lib/catalog/guard.ts`). A live POS error or a missing API key on a live build also fails the build; there is no fallback to the snapshot (`src/lib/catalog/source.ts`). The soft layer (on-sale count below 80% of baseline, or a model's "từ" price changing by more than 30%) runs only when `resolveSoftBaseline` returns a baseline, which is never the case for a snapshot source (`src/lib/catalog/live-baseline.ts`). Do not hide these failures.
- **Form submissions**: `getLeadEndpoint()` (`src/lib/lead-endpoint.ts`) prefers a non-empty runtime `FORMSPREE_ENDPOINT` (`process.env`) and otherwise uses the value the build saw (`import.meta.env.FORMSPREE_ENDPOINT`). `/lien-he` is rendered on demand, so it follows that order at request time: a valid runtime value can serve the contact form even if the build variable was missing, and a non-empty invalid runtime value locks the contact form even if the build value was valid. The footer newsletter on prerendered pages is baked at build time from the build variable; a later runtime change does not update those pages. Only when both sources are unusable is the contact form disabled and the newsletter hidden site-wide; no lead is posted from a disabled form.
- **Rebuild endpoints**: Map expected failures to a status and a fixed body (`src/lib/rebuild/`). Do not log or forward env values, hook URLs, or webhook bodies.
- **Asynchronous operations**: All asynchronous operations (e.g., API calls) should include error handling to prevent application crashes and provide informative feedback.

## 3. API Design Guidelines and Conventions

- **Rebuild and freshness** (`src/pages/api/*`): `POST /api/pos-webhook`, `GET /api/rebuild-cron`, `GET /api/freshness-cron`. Behaviour is specified in README, section "Rebuild and freshness".
- **Machine-readable build output**: `/catalog-public.json` and `/build-info.json` are published by every build.
- For any new `src/pages/api/*` route, use meaningful resource names, standard HTTP methods, and consistent responses with fixed error bodies (no secrets).

## 4. Testing Strategies and Coverage Requirements

- Unit and integration tests use Node's built-in test runner (`node --test`): `pnpm test` (`tests/*.test.mjs` and verify-skill tests), `pnpm test:build` (`tests/build/`), `pnpm test:dist` (`tests/dist/`).
- `pnpm catalog:check` runs the catalog guard against the committed snapshot.
- The full verification suite is `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs prove` (see `.cursor/skills/verify-noithatminhphuc/SKILL.md`).
- Manual checks still matter for new visual work across browsers and device sizes.

## 5. Security Protocols and Compliance Requirements

- **Secrets**: Store tokens and keys as environment variables (names in `.env.example`). Never commit values, never print them in logs, errors, or responses. Read names from code only.
- **POS**: `PANCAKE_POS_SHOP_API_KEY` is a build secret for production; do not use it outside production (see `src/lib/catalog/source.ts`).
- **Rebuild**: `POS_WEBHOOK_SECRET`, `CRON_SECRET`, `DEPLOY_HOOK_URL`, and Telegram variables are runtime secrets on production. The Deploy Hook URL is allowlisted in `src/lib/rebuild/trigger.ts` and must not appear in logs.
- **Input Sanitization**: Always sanitize user inputs to prevent XSS attacks.
- **Dependency Management**: Regularly update project dependencies to patch known vulnerabilities. Use `pnpm audit`.
- **Environment Variables**: Use `.env` files for local configuration and ensure they are not committed to version control.

## 6. Naming Conventions

- **Files and Folders**: `kebab-case` (e.g., `featured-products-section.astro`).
- **Astro Components**: `PascalCase` for component names in `.astro` files (e.g., `<FeaturedProductsSection />`).
- **TypeScript Variables/Functions**: `camelCase`.
- **CSS Classes (Tailwind)**: Leverage Tailwind's utility classes. Custom CSS classes (if any) should follow `kebab-case`.

## 7. Formatting

- Use Prettier for consistent code formatting when a `.prettierrc` file is present at the project root.
- Adhere to ESLint rules when an ESLint config is present at the project root.

## 8. Documentation

- All significant components, utility functions, and API endpoints should have clear comments explaining their purpose, parameters, and return values.
- README files should be updated with setup instructions and project overview.
- The `./docs` directory should describe the current system. Catalog, rebuild, and Cloudflare facts belong in README, `docs/deployment-guide.md`, and `docs/cloudflare-setup.md`.
