# Nội Thất Minh Phúc verification map

This directory is the maintained source for verifying the user-facing storefront. Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Launch with `.cursor/skills/verify-noithatminhphuc/helpers/launch.sh` so the site is on `http://127.0.0.1:<port>` bound to loopback, not a shared `:4321`.
- Export `VERIFY_STATE` from the launch output. Refuse to drive if it is missing.
- Run `.cursor/skills/verify-noithatminhphuc/helpers/doctor.sh "$VERIFY_STATE"` and require `USABLE`.
- Lead mock must be this run's `verify-lead-mock`. Never POST to `formspree.io`, Pancake, or a production inbox.
- Use fake personal data only (`Verify Agent`, `0900000000`, `verify-fake@example.invalid`).
- Sanity project `pwmuz9sx` / dataset `production` is public in source. Empty CMS data is a documented fallback path, not a reason to skip link checks.

## Driving conventions

- Start every recipe at `/` unless the feature lists another entry point.
- Use the ids and visible names in each feature file (`#contact-form`, `Sản phẩm`, `Gửi tin nhắn`).
- Run browser work through `node .cursor/skills/verify-noithatminhphuc/helpers/drive.mjs --state "$VERIFY_STATE" --feature <id>`.
- After a mutating submit, read `mock-leads.jsonl` as well as the page.
- Cleanup stops processes this run started and must leave `evidence/<run-id>/` in place.

## Proof and skip reporting

- Capture the action and the resulting state, not only the last screenshot.
- UI proof includes a screenshot with the Minh Phúc header visible plus `result.json`.
- Link proof includes the pathname and HTTP status (follow one redirect, treat `/404` as failure).
- Lead proof includes the mock JSONL line.
- If a route has no page, record a 404. Do not mark it verified via a different URL.
- Never weaken a journey because Sanity is empty or a page is unimplemented.

## Feature entry contract

Each feature file starts with an H1 and one paragraph of user-visible behavior, then exactly four H2 sections in this order:

1. `Sub-features`
2. `How to get to it (user POV)`
3. `Driving it with verify-helpers`
4. `Gotchas`

## Features

- [Home page and main navigation](./home-and-nav.md) — first. Render `/` with header/footer, no console errors, no 404s on internal links.
- [Contact / lead form](./contact-form.md) — second. Invalid HTML5 blocking and valid fake submit to the local mock. No live Formspree or CRM.
- [Product catalog](./product-catalog.md) — `/san-pham` listing, category filters, product detail when CMS data exists.
- [Blog](./blog.md) — `/blog` listing and a post page.
