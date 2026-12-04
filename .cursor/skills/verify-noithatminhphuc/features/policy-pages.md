# Policy pages

A shopper reads the shop's delivery and warranty policy at `/chinh-sach-giao-hang/` and `/chinh-sach-bao-hanh/`, reached from the footer of every page. Both pages are rendered from `src/data/shop-policy.json` alone: the `h1` is the page title and the list holds the page's claims, in the order the data lists them, each confirmed by the owner. The template writes no policy sentence of its own.

## Sub-features

- `policy-footer-link-<topic>`: on `/`, the footer link named after the page title opens `/chinh-sach-<topic>/` with status 200. A missing link is a failed `precondition`.
- `policy-page-<topic>`: `/chinh-sach-<topic>/` answers 200; inside `article[data-policy="<topic>"]` the `h1` equals the title and the `li` elements (text and `data-claim` id) equal `policyPage(topic).items`; the article holds no other text.
- `policy-console`: no JS console errors and no page errors during the journey.

## How to get to it (user POV)

- Footer of any page, column `Hỗ trợ`: `Chính sách giao hàng`, `Chính sách bảo hành`.
- Directly: `/chinh-sach-giao-hang/`, `/chinh-sach-bao-hanh/`.

## Driving it with verify.mjs

Preconditions:

- `src/data/shop-policy.json` passes its schema (otherwise `astro dev` fails to render and launch is not ready).

- **Run the whole feature.** Run `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs drive policy-pages`. Results go to `<run>/policy-pages/result.json`.
- **Footer link.** For each topic (order of `policyTopics`), open `/`, click `footer` → `getByRole('link', { name: <title>, exact: true })`. Proof is `NN-<topic>-from-footer.png` (or `NN-<topic>-home-footer.png` when the link is missing).
- **Page.** `page.goto('/chinh-sach-<topic>/')`; read `article[data-policy]` (`h1`, `li` text and `data-claim`, remaining text). Proof is `NN-<topic>.png` (full page) and `policy-pages.json`.
- **Console.** Proof is `console-policy.json`.

## Gotchas

- Expected values are read from `src/lib/shop-policy/shop-policy.ts` at run time, never written in the drive: changing a claim in the data changes what the drive expects.
- On a tree without the policy template (for example `main` before the policy pages), both routes answer 404 and the footer links are missing; the drive still writes the screenshots, which serve as the "before" images.
- The build-output side (sitemap, meta description, footer on every page) is checked by `tests/dist/policy-pages.test.mjs` in the static-build step.
