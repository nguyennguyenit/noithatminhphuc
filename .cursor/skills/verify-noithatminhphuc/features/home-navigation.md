# Home page and navigation

The home page `/` renders the storefront hero, sections fed by Sanity (or the hardcoded demo fallbacks), the floating header with a product dropdown, and a footer. From there a user can reach every other page through the header, the mobile menu, the hero CTAs, section links, and the footer. Every link a user can click must land on a real page.

## Sub-features

- `home-load` returns `/` with status 200, title `Nội Thất Minh Phúc`, and an h1 starting `Nội thất đẹp`.
- `home-console` means no JS console errors or uncaught exceptions on `/`.
- `home-assets` means every same-origin asset on `/` (images, scripts, CSS) returns a status below 400.
- `home-third-party-requests` (observation) lists third-party requests the egress policy blocked, such as Vercel Insights.
- `link:<path>` resolves every internal `<a href>` on `/` (header, mobile menu, main, footer) to 200 at a non-`/404` URL. Redirect chains are recorded.
- `header-click:<label>` clicks each desktop header item (`Sản phẩm`, `Bộ sưu tập`, `Blog`, `Liên hệ`) like a user and expects a 200 document.
- `header-dropdown-opens` and `header-dropdown:Ghế` cover hovering `Sản phẩm` to reveal categories and choosing `Ghế`.
- `logo-home` means the header logo returns to `/`.
- `hero-cta:Xem sản phẩm` and `hero-cta:Liên hệ tư vấn` open `/san-pham` and `/lien-he`.
- `mobile-menu-opens` and `mobile-menu-navigates` cover a 390×844 viewport, the `Menu` button, the `#mobile-menu` links, and opening `Liên hệ`.
- `crawl:<path>` visits each reachable internal page, up to depth 2 and 40 pages, in a real browser. It expects status 200, no JS console errors, and no broken same-origin assets. Links found there are resolved too.
- `prod-redirect:<source>` covers each `vercel.json` redirect. The dev server does not apply these redirects, so the destination is resolved directly.

## How to get to it (user POV)

- Open `http://127.0.0.1:4377/`.
- Desktop header (width ≥ 1024px): the logo, `Sản phẩm ▼` (hover for `Ghế`, `Bàn`, `Tủ`, `Giường`, `Phụ kiện`), `Bộ sưu tập`, `Blog`, `Liên hệ`, the hotline, the search button `Tìm kiếm` (no behavior wired), and the cart `Giỏ hàng`.
- Mobile header (< 1024px): the `Menu` button opens `#mobile-menu`.
- Hero CTAs: `Xem sản phẩm` and `Liên hệ tư vấn`. Section links: `Tìm hiểu thêm` (about), the category grid, `Xem tất cả` (featured products), the blog preview, and the CTA section.
- Footer: category links, support links (`Liên hệ`, `Câu hỏi thường gặp`, `Chính sách bảo hành`, `Chính sách giao hàng`), social links, and the newsletter form (covered by [contact-lead-form](./contact-lead-form.md)).

## Driving it with verify.mjs

Preconditions:

- `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs doctor` prints only `ok` lines.
- The Sanity dataset `pwmuz9sx/production` is reachable. `home-load` fails if `/` cannot render.

- **Run the whole feature.** Run `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs drive home-navigation`. Exit `0` means every check passed, `1` means the app failed checks, and `2` means a harness error. Results land in `<run>/home-navigation/result.json`.
- **Home render.** The drive runs `page.goto('/')`. It asserts `page.title() === 'Nội Thất Minh Phúc'` and that the first `h1` matches `Nội thất đẹp`. Proof is `01-home-desktop.png` and `01-home-desktop.aria.yml`.
- **Every link.** The drive collects `a[href]` with its region (`header`, `mobile-menu`, `main`, `footer`). It writes `links-home.json` and resolves each internal path with manual redirects into `link-checks.json`. A failing `link:` check carries a `curl` repro and the link text and region it came from.
- **Header click-through.** The drive clicks `page.locator('header nav').getByRole('link', { name: /^<label>/ })`. It records the main-frame document status and writes `02-header-click-<label>.png`.
- **Dropdown.** The drive hovers the `Sản phẩm` link and then clicks `getByRole('link', { name: 'Ghế', exact: true })` inside `header nav`. Proof is `03-header-dropdown-open.png` and `04-header-dropdown-ghe.png`.
- **Mobile menu.** In a 390×844 context the drive clicks `page.locator('header').getByRole('button', { name: 'Menu' })`. It asserts that `#mobile-menu` is visible with all four nav links, then clicks `Liên hệ`. Proof is `06-mobile-menu-open.png` and `07-mobile-menu-lien-he.png`.
- **Crawl.** The drive visits every page reachable from `/` (depth 2). Proof is `crawl.json`, with per-page status, JS console errors, and same-origin asset errors.
- **Production redirects.** The drive reads `vercel.json` and resolves each `destination`. Proof is `prod-redirects.json`.

## Gotchas

- `astro dev` injects the Astro dev toolbar, which has its own button named `Menu`. Always scope the hamburger to `header`, or the click hits a strict-mode violation.
- The dev server ignores `vercel.json`. In dev, `/san-pham` renders the product index, but production redirects it to `/san-pham/tat-ca`. `prod-redirect:/san-pham` checks that target.
- An unknown category or product slug does `Astro.redirect('/404')`. The result is a 302 to `/404` and then a 404, so a link check must follow redirects. The status of the first hop alone looks like success.
- The category grid, featured products, and blog preview fall back to hardcoded demo items when Sanity returns nothing. Their links point at slugs that do not exist in the CMS. A green `home-load` therefore says nothing about those links.
- With `webAnalytics` enabled, the Vercel adapter injects `cdn.vercel-insights.com/v1/script.debug.js` in dev. The egress policy blocks it and records it as an observation, not a bug.
- The first SSR render after launch takes about 1.5s or more, because every page fetches Sanity live. Do not shorten the 60s request timeouts.
- Image 404s show up both as `httpErrors` (`home-assets`) and as console `Failed to load resource` lines. JS console checks exclude the latter to avoid double-counting.
