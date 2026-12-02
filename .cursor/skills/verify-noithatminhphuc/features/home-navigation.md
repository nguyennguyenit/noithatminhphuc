# Home page and navigation

The home page `/` renders the café-furniture storefront: a dark utility bar, the logo row with call, Zalo and `Nhận báo giá`, a row of six product categories, the hero, sections fed by Sanity (hidden when the CMS has nothing for them), and a footer. From there a user can reach every other page through the header, the mobile menu, the hero CTA, section links, and the footer. Every link a user can click must land on a real page.

## Sub-features

- `home-load` returns `/` with status 200, title `Nội Thất Minh Phúc`, and an h1 matching `Bàn ghế quán cafe`.
- `home-console` means no JS console errors or uncaught exceptions on `/`.
- `home-assets` means every same-origin asset on `/` (images, scripts, CSS) returns a status below 400.
- `home-third-party-requests` (observation) lists third-party requests the egress policy blocked, such as Vercel Insights.
- `link:<path>` resolves every internal `<a href>` on `/` (header, mobile menu, main, footer) to 200 at a non-`/404` URL. Redirect chains are recorded.
- `header-click:<label>` clicks each desktop header link like a user and expects a 200 document: the categories `Bàn ghế cafe`, `Ghế cafe`, `Bàn cafe`, `Bàn ghế cafe ngoài trời`, `Xe quầy cafe`, `Phụ kiện`, and the utility links `Theo kiểu quán`, `Công trình`, `Blog`, `Liên hệ`.
- `header-quote-dialog` means the header button `Nhận báo giá` opens `dialog#quote-dialog` with the fields `Họ và tên`, `Số điện thoại / Zalo`, `Số lượng`, `Khu vực`, `Ghi chú`.
- `logo-home` means the header logo returns to `/`.
- `hero-cta:Xem mẫu bàn ghế` opens `/san-pham/` (h1 `Bàn ghế cafe`); `hero-cta:Nhận báo giá cho quán` opens the quote dialog.
- `mobile-menu-opens` and `mobile-menu-navigates` cover a 390×844 viewport, the `Menu` button, the `#mobile-menu` links, and opening `Liên hệ`.
- `crawl:<path>` visits each reachable internal page, up to depth 2 and 40 pages, in a real browser. It expects status 200, no JS console errors, and no broken same-origin assets. Links found there are resolved too.
- `prod-redirect:<source>` covers each `vercel.json` redirect. The dev server does not apply these redirects, so the destination is resolved directly.

## How to get to it (user POV)

- Open `http://127.0.0.1:4377/`.
- Utility bar (width ≥ 1024px for the links): `Theo kiểu quán`, `Công trình`, `Blog`, `Liên hệ`, and the hotline.
- Logo row: the logo, the call button, `Zalo`, and the `Nhận báo giá` button (opens the quote dialog).
- Category row (width ≥ 1024px): `Bàn ghế cafe`, `Ghế cafe`, `Bàn cafe`, `Bàn ghế cafe ngoài trời`, `Xe quầy cafe`, `Phụ kiện`.
- Mobile header (< 1024px): the `Menu` button opens `#mobile-menu` with the categories, the utility links, `Gọi ngay` and `Nhận báo giá`.
- Hero: link `Xem mẫu bàn ghế` and button `Nhận báo giá cho quán`. Section links: category tiles, `Xem tất cả` (featured products), `Theo kiểu quán` tiles, `Xem tất cả công trình`, the blog preview, and the showroom block.
- Footer: category links, support links (`Nhận báo giá`, `Theo kiểu quán`, `Công trình`, `Blog`), contact links.

## Driving it with verify.mjs

Preconditions:

- `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs doctor` prints only `ok` lines.
- The Sanity dataset `pwmuz9sx/production` is reachable. `home-load` fails if `/` cannot render.

- **Run the whole feature.** Run `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs drive home-navigation`. Exit `0` means every check passed, `1` means the app failed checks, and `2` means a harness error. Results land in `<run>/home-navigation/result.json`.
- **Home render.** The drive runs `page.goto('/')`. It asserts `page.title() === 'Nội Thất Minh Phúc'` and that the first `h1` matches `Bàn ghế quán cafe`. Proof is `01-home-desktop.png` and `01-home-desktop.aria.yml`.
- **Every link.** The drive collects `a[href]` with its region (`header`, `mobile-menu`, `main`, `footer`). It writes `links-home.json` and resolves each internal path with manual redirects into `link-checks.json`. A failing `link:` check carries a `curl` repro and the link text and region it came from.
- **Header click-through.** The drive clicks `page.locator('header nav').getByRole('link', { name: <label>, exact: true })`. It records the main-frame document status and writes `02-header-click-<label>.png`.
- **Quote dialog.** The drive clicks `header` → `getByRole('button', { name: 'Nhận báo giá', exact: true })` and checks the five labelled fields inside `dialog#quote-dialog`. Proof is `03-header-quote-dialog.png`.
- **Mobile menu.** In a 390×844 context the drive clicks `page.locator('header').getByRole('button', { name: 'Menu' })`. It asserts that `#mobile-menu` is visible with every header link, then clicks `Liên hệ`. Proof is `06-mobile-menu-open.png` and `07-mobile-menu-lien-he.png`.
- **Crawl.** The drive visits every page reachable from `/` (depth 2). Proof is `crawl.json`, with per-page status, JS console errors, and same-origin asset errors.
- **Production redirects.** The drive reads `vercel.json` and resolves each `destination`. Proof is `prod-redirects.json`.

## Gotchas

- `astro dev` injects the Astro dev toolbar, which has its own button named `Menu`. Always scope the hamburger to `header`, or the click hits a strict-mode violation.
- The dev server ignores `vercel.json`. In dev, `/san-pham` renders the product index, but production redirects it to `/san-pham/tat-ca`, which `src/pages/san-pham/[category].astro` renders as the full `Bàn ghế cafe` listing. `prod-redirect:/san-pham` checks that target.
- Category links `/san-pham/ghe-cafe/`, `/san-pham/ban-cafe/`, `/san-pham/xe-quay-cafe/` and `/san-pham/phu-kien/` are planned categories (`PLANNED_CATEGORIES` in `src/lib/navigation.ts`): until Sanity has them they render an empty, noindex page with status 200.
- An unknown category, product or blog slug does `Astro.redirect('/404')`. The result is a 302 to `/404` and then a 404, so a link check must follow redirects. The status of the first hop alone looks like success.
- Featured products, projects, testimonials and the blog preview are hidden when the CMS (or `src/config/projects.ts`) has nothing for them; there are no demo fallbacks.
- With `webAnalytics` enabled, the Vercel adapter injects `cdn.vercel-insights.com/v1/script.debug.js` in dev. The egress policy blocks it and records it as an observation, not a bug.
- The first SSR render after launch takes about 1.5s or more, because every page fetches Sanity live. Do not shorten the 60s request timeouts.
- Image 404s show up both as `httpErrors` (`home-assets`) and as console `Failed to load resource` lines. JS console checks exclude the latter to avoid double-counting.
