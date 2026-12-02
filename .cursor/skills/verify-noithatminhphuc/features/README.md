# Nội Thất Minh Phúc verification map

This directory is the maintained source for verifying the user-facing behavior of the noithatminhphuc storefront (Astro site, Sanity CMS content, Formspree contact form). Read this index before driving the site, then use the matching feature file as the recipe. Every recipe is automated by `bin/verify.mjs drive <feature>`; the feature file says what that drive does and what proves it.

## Baseline preconditions

- Run from the repo root. Helpers live in `.cursor/skills/verify-noithatminhphuc/`; below `V=.cursor/skills/verify-noithatminhphuc`.
- Launch the site with `node $V/bin/verify.mjs launch`. It serves `astro dev` at `http://127.0.0.1:4377` and a mock lead endpoint at `http://127.0.0.1:4378`.
- Set `VERIFY_EVIDENCE_DIR=<dir>` to choose where proof lands (default `$V/runs/`). Each run writes `<dir>/<run-id>/`.
- Content comes from the live public Sanity dataset `pwmuz9sx/production` (read-only; hardcoded in `astro.config.mjs` and `src/lib/sanity.ts`). There is no local seed. At map time the dataset held 1 category (`ban-ghe-ngoai-troi`), 1 product, 0 posts, and 0 testimonials.
- Run `node $V/bin/verify.mjs doctor` and require every line to print `ok`.
- Never drive an instance that was not started by this verification run. `launch` refuses when port 4377 or 4378 already has a listener.

## Driving conventions

- Start every recipe from `/` or the entry point it names. Do not reuse state from another recipe.
- Prefer ARIA roles and accessible names (`getByRole('link', { name: 'Liên hệ', exact: true })`, `form.getByLabel('Họ và tên', { exact: true })`) over CSS. The few CSS handles used (`form#contact-form`, `dialog#quote-dialog`, `#mobile-menu`, `#product-grid`, `[data-product-card]`, `[data-product-count]`) are ids or data attributes in the source.
- Browser egress policy (in `lib/browser.mjs`): our two local ports continue; Formspree, Pancake, and other lead/CRM hosts are re-routed to the mock; GETs to Google Fonts and `cdn.sanity.io` continue; everything else is aborted and logged in `network.json`.
- Leads are fake. They are tagged with the run ID and use `@example.invalid` addresses and phone `0900000000`.

## Proof and skip reporting

- Each drive writes `<run>/<feature>/result.json`, with one entry per check holding `expected`, `actual`, `evidence`, and a `repro` for failures. It also writes screenshots (`*.png`), ARIA snapshots (`*.aria.yml`), console/HTTP-error logs (`console-*.json`), and `network.json`.
- Mock lead proof is `<run>/mock/requests.jsonl` plus `<run>/contact-lead-form/mock-requests.json`. Each entry records method, fields, and the original target URL.
- Severity `bug` or `precondition` fails the feature. Severity `observation` is recorded but never fails it.
- `drive` exits with 0 when every check passes, 1 when the app failed checks, and 2 on a harness error. A failing check with a screenshot is a successful verification.
- Report an unreachable path with the attempted command and the unmet precondition. Do not report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order: `Sub-features`, `How to get to it (user POV)`, `Driving it with verify.mjs`, and `Gotchas`.

## Features

- [Home page and navigation](./home-navigation.md) covers home render, console and asset health, every internal link, the desktop header links and quote dialog, hero CTAs, the mobile menu, a depth-2 crawl, and production redirect targets.
- [Contact / lead form](./contact-lead-form.md) covers the `/lien-he` quote form (valid, empty, missing phone, and whitespace-only submits), the form action target, the `Nhận báo giá` dialog, and the no-real-egress invariant.
- [Product catalog](./product-catalog.md) covers `/san-pham`, category pages, product detail, the detail contact link, and the `Mẫu bán chạy` products on the home page.

## Not yet mapped

- Quick filters (`Lọc nhanh` chips) and sort on `#product-grid` (client-side, matched on product names).
- Blog post content. The dataset has 0 posts, so `/blog` shows its empty state and no `/blog/<slug>` page is reachable; the table of contents, related products and FAQ on a post are unverified until the CMS has a post.
- Sanity Studio at `/studio`. This is an admin surface, not a storefront path. It needs a Sanity login, so the drives never touch it.
- Production-only behavior: Vercel headers/CSP from `vercel.json`, Vercel redirects (only their destinations are checked), and a real Formspree response.
