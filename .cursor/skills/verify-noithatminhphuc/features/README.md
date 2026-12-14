# Nội Thất Minh Phúc verification map

This directory is the maintained source for verifying the user-facing behavior of the noithatminhphuc storefront (Astro site, catalog from Pancake POS through the committed snapshot, Formspree contact form). Read this index before driving the site, then use the matching feature file as the recipe. Every recipe is automated by `bin/verify.mjs drive <feature>`; the feature file says what that drive does and what proves it.

## Baseline preconditions

- Run from the repo root. Helpers live in `.cursor/skills/verify-noithatminhphuc/`; below `V=.cursor/skills/verify-noithatminhphuc`.
- Launch the site with `node $V/bin/verify.mjs launch`. It serves `astro dev` (or, with `VERIFY_SERVE=build`, the production build under `wrangler dev`) at `http://127.0.0.1:4377` and a mock (lead endpoints and POS API) at `http://127.0.0.1:4378`.
- Set `VERIFY_EVIDENCE_DIR=<dir>` to choose where proof lands (default `$V/runs/`). Each run writes `<dir>/<run-id>/`.
- The catalog comes from the committed snapshot `src/data/catalog-snapshot.json` (`CATALOG_SOURCE=snapshot` is pinned by launch; the POS base URL points at the mock and the key is a canary). At the 2026-12-01 POS read it held 101 variations grouped into 29 models (Ghế cafe 21, Bàn cafe 6, Xe quầy cafe 1, Phụ kiện 1). `node scripts/catalog.mjs urls` lists the product URLs.
- Run `node $V/bin/verify.mjs doctor` and require every line to print `ok`.
- Never drive an instance that was not started by this verification run. `launch` refuses when port 4377 or 4378 already has a listener.

## Driving conventions

- Start every recipe from `/` or the entry point it names. Do not reuse state from another recipe.
- Prefer ARIA roles and accessible names (`getByRole('link', { name: 'Liên hệ', exact: true })`, `form.getByLabel('Họ và tên', { exact: true })`) over CSS. The few CSS handles used (`form#contact-form`, `dialog#quote-dialog`, `#mobile-menu`, `#product-grid`, `[data-product-card]`, `[data-product-count]`) are ids or data attributes in the source.
- Browser egress policy (in `lib/browser.mjs`): our two local ports continue; Formspree, the POS API and other lead/CRM hosts are re-routed to the mock; GETs to Google Fonts continue; `content.pancake.vn` continues for image GETs only; everything else is aborted and logged in `network.json`.
- Leads are fake. They are tagged with the run ID and use `@example.invalid` addresses and phone `0900000000`.

## Proof and skip reporting

- Each drive writes `<run>/<feature>/result.json`, with one entry per check holding `expected`, `actual`, `evidence`, and a `repro` for failures. It also writes screenshots (`*.png`), ARIA snapshots (`*.aria.yml`), console/HTTP-error logs (`console-*.json`), and `network.json`.
- Mock lead proof is `<run>/mock/requests.jsonl` plus `<run>/contact-lead-form/mock-requests.json`. Each entry records method, fields, and the original target URL.
- Severity `bug` or `precondition` fails the feature. Severity `observation` is recorded but never fails it. A journey step whose element is missing records its check as a failed `precondition`.
- `drive` exits with 0 when every check passes, 1 when the app failed checks, and 2 on a harness error. A failing check with a screenshot is a successful verification.
- Report an unreachable path with the attempted command and the unmet precondition. Do not report a skipped entry point as verified through a different path.
- Check ids that existed only for the removed demo pages are listed in `../ledger-dynamic-removed.json` (id, URL, reason, expected 404 or 301 with destination). `tests/dist/dist-catalog.test.mjs` checks each entry against the build output and `public/_redirects`.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order: `Sub-features`, `How to get to it (user POV)`, `Driving it with verify.mjs`, and `Gotchas`.

## Features

- [Home page and navigation](./home-navigation.md) covers home render, console and asset health, every internal link, the desktop header links and quote dialog, hero CTAs, the mobile menu, a depth-3 crawl that must reach every catalog page, and production redirect targets.
- [Contact / lead form](./contact-lead-form.md) covers the `/lien-he` quote form (valid, empty, missing phone, and whitespace-only submits), the form action target, the `Nhận báo giá` dialog, and the no-real-egress invariant.
- [Policy pages](./policy-pages.md) covers the footer links to `/chinh-sach-giao-hang/` and `/chinh-sach-bao-hanh/` and checks each page's title and claims against `src/data/shop-policy.json`.
- [Product catalog](./product-catalog.md) covers `/san-pham`, category pages, product detail, the detail contact link, the `Mẫu bàn ghế cafe` models on the home page, the product URL set, supplier codes, and the no-POS-request invariant.

## Not yet mapped

- Quick filters (`Lọc nhanh` chips) and sort on `#product-grid` (client-side); the filter rule itself is covered by `tests/catalog-quick-filters.test.mjs`.
- Blog posts: no browser journey. `/blog` stays an empty `noindex` page until a post in `src/content/blog/` has `draft: false`. Covered by `pnpm test` (`tests/blog-*.test.mjs`: schema, drafts, content gate), `pnpm test:build` (`tests/build/blog-build.test.mjs`: real build of the fixture post, its JSON-LD and sitemap entry, failing builds) and the static-build step (`tests/dist/dist-seo.test.mjs`, `tests/dist/dist-catalog.test.mjs`: one page per published post, none per draft).
- Production-only behavior: Cloudflare headers/CSP and redirects as served (the static-build step checks them as configuration), a production build reading live POS, and a real Formspree response.
- Rebuild endpoints and files: `/api/pos-webhook`, `/api/rebuild-cron`, `/api/freshness-cron`, `/build-info.json`, `/catalog-public.json` have no browser journey (machines call them). They are covered by `pnpm test` (`tests/rebuild-*.test.mjs`: secret, Deploy Hook, Telegram, freshness, baseline), `pnpm test:build` (production builds g, h, i) and the static-build step (`tests/dist/dist-rebuild.test.mjs`).
