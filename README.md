# Nội Thất Minh Phúc — noithatminhphuc.com

Astro 5 site for Bàn ghế cafe Minh Phúc. Every page is prerendered except `/lien-he` (rendered on demand for its form endpoint) and three machine endpoints under `/api/` (rebuild). The product catalog is read from Pancake POS at build time, grouped into the models pinned in `src/lib/catalog/model-map.ts` and checked by a guard: a POS error, an empty or unknown catalog, a price jump or an outside image host fails the build, so the previous deployment stays live.

## Shop policy

`src/data/shop-policy.json` is the only source of the shop's policy claims (each with `confirmedAt` and `confirmedBy: "anh Nguyên"`) and of the policy pages that list them. `src/lib/shop-policy/shop-policy.ts` checks it with a strict schema when the build loads it (an error names the field, e.g. `claims.warranty.confirmedAt: Required`) and exposes `claimText(id)` (`ClaimId` is the literal union of the JSON keys, so a mistyped id fails `astro check`), `policyPage(topic)` and `policyTopics`. `src/pages/chinh-sach-[topic].astro` renders `/chinh-sach-giao-hang/` and `/chinh-sach-bao-hanh/` from the data; the footer links them. `tests/dist/policy-pages.test.mjs` checks the built article text equals the data. To change a policy, change the JSON in a PR.

## Catalog source

| Where | Source |
| :-- | :-- |
| Production (`DEPLOY_ENV=production`, or `VERCEL_ENV=production`) | live POS (`PANCAKE_POS_SHOP_API_KEY`, required), compared with the committed snapshot; `PUBLIC_SITE_URL` ignored |
| Dev, CI, preview | committed snapshot `src/data/catalog-snapshot.json` (public fields only, no key) |
| Escape hatch | `CATALOG_SOURCE=snapshot` forces the snapshot (warned in production) |

The snapshot is regenerated without a key from a recorded POS read: `node tests/fixtures/pos/replay-public-variations.mjs` (see `tests/fixtures/pos/README.md`). `scripts/catalog.mjs` checks a catalog, writes a snapshot from POS, or lists product URLs (header of the file).

Every build also publishes `/catalog-public.json` (the snapshot format) and `/build-info.json` (`schemaVersion`, `builtAt`, `catalogSource`, `catalogFetchedAt`, `catalogHash`, `variationCount`, `models[{slug, priceFrom}]`). A production build compares POS with the live `/build-info.json` (the deployed prices, merged over the snapshot); when that file cannot be read it compares with the snapshot and logs `baseline=snapshot (live build-info: <reason>)`.

## Rebuild and freshness

| Trigger | Path | Does |
| :-- | :-- | :-- |
| POS webhook (type `products`) | `POST /api/pos-webhook`, header `x-pos-webhook-secret` | calls the Deploy Hook on every product change (Workers Builds skips a hook call while a build from it is still queued; 10 builds/minute per Worker). Other bodies: 204 and one log line `ignored` with key names. Hook failure: 502, POS redelivers after 10 and 40 minutes |
| Cron Trigger `0 20 * * *` (03:00 VN, `wrangler.jsonc`) | Worker `scheduled` → `runRebuildCron` (`GET /api/rebuild-cron` with Bearer `CRON_SECRET` stays for manual calls) | calls the Deploy Hook |
| Cron Trigger `0 0 * * *` (07:00 VN, `wrangler.jsonc`) | Worker `scheduled` → `runFreshnessCron` (`GET /api/freshness-cron` with Bearer `CRON_SECRET` stays for manual calls) | reads the live `/build-info.json`; `catalogFetchedAt` older than 26 h, or the file unreadable, sends one Telegram message |
| GitHub Actions, weekly | `.github/workflows/catalog-snapshot.yml` | reads `/catalog-public.json` from live (no key) via `scripts/catalog-snapshot-from-live.mjs`; when variations changed, opens or updates a PR on `chore/catalog-snapshot` (never merges) |

Env (Production only): `POS_WEBHOOK_SECRET`, `CRON_SECRET`, `DEPLOY_HOOK_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (see `.env.example`). `DEPLOY_HOOK_URL` must be a Vercel Deploy Hook (`https://api.vercel.com/v1/integrations/deploy/…`) or a Cloudflare Deploy Hook (`https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>` or `…/client/v4/pages/webhooks/deploy_hooks/<id>`): https, default port, no user/password, no `#fragment`; any other URL is refused (`hook-url-invalid`). `VERCEL_DEPLOY_HOOK_URL` is still read when `DEPLOY_HOOK_URL` is empty. Changing one needs a redeploy. The webhook URL is `https://www.noithatminhphuc.com/api/pos-webhook` (the apex redirects).

Runbook:
- **Telegram "build catalog không lên live"**: the last builds failed (guard or POS). Open the latest build log in Cloudflare (Workers & Pages > Worker > Deployments / Builds); the guard prints every issue (`unmapped: "<name>"` → add an alias in `model-map.ts` by PR; `price-jump` → see below). "không đọc được /build-info.json": check the live site and the domain.
- **A real price change over 30%** fails the guard by design. Fix: PR that updates the price in `src/data/catalog-snapshot.json`; set `CATALOG_SOURCE=snapshot` on Production and redeploy (the site serves the snapshot prices, warned); then remove the variable and redeploy (the next live build compares with the new live file).
- **Rollback** (Worker > Deployments, or `wrangler rollback`) lasts until the next build deploys: the POS webhook and the nightly cron trigger builds from `main`, so fix `main` (or pause the hook) to keep an older version live [not verified on the dashboard]. Back to Vercel: `docs/cloudflare-setup.md` §6.
- **The weekly snapshot PR** turns `tests/catalog-snapshot-real.test.mjs` (and possibly `tests/dist`, hand-written 01/12 prices) red until the reviewer updates those constants or closes the PR.
- **Denser freshness cron**: Cloudflare allows a schedule such as `*/15 * * * *` (free plan: 5 Cron Triggers per account); add alert de-duplication first, or a stale catalog sends 96 messages a day, and relax the daily-schedule check in `tests/rebuild-cron.test.mjs`.
- **Measure price → live** after setup: `node scripts/measure-price-to-live.mjs --url <product page> --expect-price <new price> --t0 now --timeout 1800`, then save the price in POS; it prints the minutes and a JSON line. Use a single-variation model (`ghe-bar-90cm`, `ghe-ban-luoi-vuong-chu-thap`), change under 30%, do not trigger the hook by hand while measuring.

## Environment

See `.env.example`. Production switch: `DEPLOY_ENV=production` (`VERCEL_ENV=production` still accepted; `src/lib/deploy-env.ts`). Build (Production only): `PANCAKE_POS_SHOP_API_KEY`, `PANCAKE_POS_SHOP_ID`; optional `CATALOG_SOURCE`, `PUBLIC_GA4_ID`. Runtime (Production only): see "Rebuild and freshness". Forms: `FORMSPREE_ENDPOINT` (read at build time by the static pages' newsletter and at request time by `/lien-he`).

## Cloudflare

The site runs as the Worker `noithatminhphuc` (`wrangler.jsonc`, adapter `@astrojs/cloudflare` 12): static files from `dist/`, the Worker (`dist/_worker.js`, entry `src/worker.ts`) renders `/lien-he` and `/api/*` and runs the two Cron Triggers (`src/lib/platform/scheduled.ts`). `public/_redirects` and `public/_headers` apply only to static files; `src/middleware.ts` adds the same security headers to Worker responses (`tests/security-headers.test.mjs` checks they equal `public/_headers`). Dashboard setup, checks and rollback: [docs/cloudflare-setup.md](docs/cloudflare-setup.md).

Variables (names only; build = Settings > Build > Build variables and secrets, runtime = Settings > Variables and Secrets):

| Name | Build / runtime | Required | Notes |
| :-- | :-- | :-- | :-- |
| `PANCAKE_POS_SHOP_API_KEY` | build secret (Production); runtime secret | Production | runtime use: `/api/lead` (form lead PR) |
| `PANCAKE_POS_SHOP_ID` | build | Production | |
| `DEPLOY_ENV` | build, `production` on Production only | Production | `src/lib/deploy-env.ts` |
| `CATALOG_SOURCE` | build | no | `snapshot` forces the committed snapshot |
| `PUBLIC_GA4_ID` | build | no | |
| `FORMSPREE_ENDPOINT` | build **and** runtime (plain variable, same value) | yes | build: footer newsletter on every prerendered page; runtime: `/lien-he` (Worker, `process.env`, falls back to the build value). Missing build value hides the newsletter; missing both disables the contact form |
| `POS_WEBHOOK_SECRET` | runtime secret | Production | ≥ 32 characters |
| `DEPLOY_HOOK_URL` | runtime secret | Production | Workers Builds Deploy Hook (`https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>`; only Cloudflare or Vercel hook URLs are accepted, see "Rebuild and freshness"); `VERCEL_DEPLOY_HOOK_URL` is read when it is empty |
| `CRON_SECRET` | runtime secret | no | only for calling `GET /api/*-cron` by hand; the Cron Triggers do not use it |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | runtime secret | Production | freshness alert |
| `LEAD_*` | | | belong to the form lead PR |

## Commands

| Command | Action |
| :-- | :-- |
| `pnpm install` | Install dependencies (Node 24: `engines` is `24.x`; only CI pins an exact version, 24.22.1) |
| `pnpm dev` | Dev server at `localhost:4321` (snapshot catalog) |
| `pnpm build` | `astro check` + build to `dist/` (static files + Worker in `dist/_worker.js`) |
| `pnpm test` | Unit tests (`tests/*.test.mjs`), properties (`tests/props/`, fast-check; replay with `FC_SEED=<seed>` from the log) and the verify skill's tests (run `npm ci` in `.cursor/skills/verify-noithatminhphuc` first) |
| `pnpm test:build` | Real builds against a loopback POS mock, one at a time (`tests/build/`) |
| `pnpm test:dist` | Tests on the last build output (`tests/dist/`; build first), then again on an empty build: every test must fail there inside the test; one that passes, or has no result of its own (its file crashed while loading, it was skipped or not run), fails the run |
| `node scripts/prove-property-on-commit.mjs <test> <rev>` | A regression property must FAIL on an assertion on the code of `<rev>` (e.g. `<fix>^`) and PASS at HEAD; any other failure there (a thrown TypeError, a load error) refuses the proof; prints the two lines for the PR body |
| `pnpm catalog:check` | Guard the committed snapshot |
| `scripts/lighthouse-seo.sh <dir>` | Local Lighthouse SEO of 5 static pages |

The three test commands go through `scripts/test-nonempty.mjs`: a test file with 0 tests, or any skipped, todo or cancelled test or suite, fails them.

Verification suite (browser journeys + static build): `.cursor/skills/verify-noithatminhphuc/SKILL.md`.
