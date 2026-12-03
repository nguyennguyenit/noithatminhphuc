# Nội Thất Minh Phúc — noithatminhphuc.com

Astro 5 site for Bàn ghế cafe Minh Phúc. Every page is prerendered except `/lien-he` (rendered on demand for its form endpoint). The product catalog is read from Pancake POS at build time, grouped into the models pinned in `src/lib/catalog/model-map.ts` and checked by a guard: a POS error, an empty or unknown catalog, a price jump or an outside image host fails the build, so the previous deployment stays live.

## Catalog source

| Where | Source |
| :-- | :-- |
| Production (`DEPLOY_ENV=production`, or `VERCEL_ENV=production`) | live POS (`PANCAKE_POS_SHOP_API_KEY`, required), compared with the committed snapshot; `PUBLIC_SITE_URL` ignored |
| Dev, CI, preview | committed snapshot `src/data/catalog-snapshot.json` (public fields only, no key) |
| Escape hatch | `CATALOG_SOURCE=snapshot` forces the snapshot (warned in production) |

The snapshot is regenerated without a key from a recorded POS read: `node tests/fixtures/pos/replay-public-variations.mjs` (see `tests/fixtures/pos/README.md`). `scripts/catalog.mjs` checks a catalog, writes a snapshot from POS, or lists product URLs (header of the file).

## Environment

See `.env.example`. Production switch: `DEPLOY_ENV=production` (`VERCEL_ENV=production` still accepted; `src/lib/deploy-env.ts`). Build (Production only): `PANCAKE_POS_SHOP_API_KEY`, `PANCAKE_POS_SHOP_ID`; optional `CATALOG_SOURCE`, `PUBLIC_GA4_ID`. Forms: `FORMSPREE_ENDPOINT` (read at build time by the static pages' newsletter and at request time by `/lien-he`).

## Commands

| Command | Action |
| :-- | :-- |
| `pnpm install` | Install dependencies |
| `pnpm dev` | Dev server at `localhost:4321` (snapshot catalog) |
| `pnpm build` | `astro check` + build to `.vercel/output` |
| `pnpm test` | Unit tests (`tests/*.test.mjs`) |
| `pnpm test:build` | Real builds against a loopback POS mock, one at a time (`tests/build/`) |
| `pnpm test:dist` | Tests on the last build output (`tests/dist/`; build first) |
| `pnpm catalog:check` | Guard the committed snapshot |
| `scripts/lighthouse-seo.sh <dir>` | Local Lighthouse SEO of 5 static pages |

Verification suite (browser journeys + static build): `.cursor/skills/verify-noithatminhphuc/SKILL.md`.
