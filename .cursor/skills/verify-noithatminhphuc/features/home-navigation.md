# Home page and navigation

The home page `/` renders the café-furniture storefront: a dark utility bar, the logo row with call, Zalo and `Nhận báo giá`, a row of product categories, the hero, sections fed by the catalog (and by `src/config/*.ts`, hidden when empty), and a footer. From there a user can reach every other page through the header, the mobile menu, the hero CTA, section links, and the footer. Every link a user can click must land on a real page.

## Sub-features

- `home-load` returns `/` with status 200, title `Bàn ghế cafe giá rẻ, đẹp cho quán | Nội Thất Minh Phúc`, and an h1 `Bàn ghế cafe giá rẻ, đẹp cho quán`.
- `home-console` means no JS console errors or uncaught exceptions on `/`.
- `home-assets` means every same-origin asset on `/` (images, scripts, CSS) returns a status below 400.
- `home-third-party-requests` (observation) lists third-party requests the egress policy blocked.
- `link:<path>` resolves every internal `<a href>` on `/` and on every crawled page (header, mobile menu, main, footer) to 200 at a non-`/404` URL. Redirect chains are recorded.
- `header-click:<label>` clicks each desktop header link like a user and expects a 200 document: the product categories of the category row and the utility links `Theo kiểu quán`, `Blog` (only once a blog post is published), `Liên hệ`.
- `header-quote-dialog` means the header button `Nhận báo giá` opens `dialog#quote-dialog` with the fields `Họ và tên`, `Số điện thoại / Zalo`, `Số lượng`, `Khu vực`, `Ghi chú`.
- `logo-home` means the header logo returns to `/`.
- `hero-cta:Xem mẫu bàn ghế` opens `/san-pham/` (h1 `Bàn ghế cafe`); `hero-cta:Nhận báo giá cho quán` opens the quote dialog.
- `mobile-menu-opens` and `mobile-menu-navigates` cover a 390×844 viewport, the `Menu` button, the `#mobile-menu` links, and opening `Liên hệ`.
- `crawl:<path>` visits each reachable internal page, up to depth 3 and 60 pages, once per path (`/x`, `/x/` and `/x?query` count as one page), in a real browser, six pages at a time within each depth level (links are then processed in queue order, so the pages and link sources match a one-page-at-a-time crawl). It expects status 200, no JS console errors, and no broken same-origin assets. Links found there are resolved too.
- `crawl-complete` requires the crawl to have visited every product page (`node scripts/catalog.mjs urls`), the hub, every category in `CATEGORY_ORDER` (4), `/bo-suu-tap`, `/lien-he` and `/blog` (only once a blog post is published), and to have stopped with an empty queue.
- `menu-no-empty-noindex-links` means the header, mobile menu and footer on `/` have no link to `/cong-trinh/` (an empty `noindex` page until `src/config/projects.ts` lists real projects) and, while every blog post is a draft, no link to `/blog/`. The expected menu is read from `src/lib/navigation.ts` with the blog state computed from `src/content/blog/*.md` (`publishesPost`), the same rule as `src/lib/blog/blog-in-menus.ts`.
- `prod-redirect:<source>` covers each `public/_redirects` rule. The dev server does not apply these redirects, so the destination is resolved directly.

## How to get to it (user POV)

- Open `http://127.0.0.1:4377/`.
- Utility bar (width ≥ 1024px for the links): `Theo kiểu quán`, `Blog` (only once a blog post is published), `Liên hệ`, and the hotline. No `Công trình`.
- Logo row: the logo, the call button, `Zalo`, and the `Nhận báo giá` button (opens the quote dialog).
- Category row (width ≥ 1024px): `Bàn ghế cafe`, `Ghế cafe`, `Bàn cafe`, `Xe quầy cafe`, `Phụ kiện` (every catalog category, ordered by `CAFE_MENU_PRIORITY` in `src/lib/navigation.ts`).
- Mobile header (< 1024px): the `Menu` button opens `#mobile-menu` with the categories, the utility links, `Gọi ngay` and `Nhận báo giá`.
- Hero: link `Xem mẫu bàn ghế` and button `Nhận báo giá cho quán`. Section links: category tiles, `Xem tất cả` (catalog models), `Theo kiểu quán` tiles, and the quote block.
- Footer: category links and `Bộ sưu tập` (the only link to `/bo-suu-tap`), support links (`Nhận báo giá`, `Theo kiểu quán`, `Blog` only once a blog post is published; no `Công trình`), contact links.

## Driving it with verify.mjs

Preconditions:

- `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs doctor` prints only `ok` lines.
- The committed catalog snapshot passes the guard; otherwise `/` does not render and `home-load` fails.

- **Run the whole feature.** Run `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs drive home-navigation`. Exit `0` means every check passed, `1` means the app failed checks, and `2` means a harness error. Results land in `<run>/home-navigation/result.json`.
- **Home render.** The drive runs `page.goto('/')`. It asserts `page.title() === 'Bàn ghế cafe giá rẻ, đẹp cho quán | Nội Thất Minh Phúc'` and that the first `h1` is `Bàn ghế cafe giá rẻ, đẹp cho quán`. Proof is `01-home-desktop.png` and `01-home-desktop.aria.yml`.
- **Every link.** The drive collects `a[href]` with its region (`header`, `mobile-menu`, `main`, `footer`). It writes `links-home.json` and resolves each internal path with manual redirects into `link-checks.json`. A failing `link:` check carries a `curl` repro and the link text and region it came from.
- **Header click-through.** The drive clicks `page.locator('header nav').getByRole('link', { name: <label>, exact: true })`. It records the main-frame document status and writes `02-header-click-<label>.png`.
- **Quote dialog.** The drive clicks `header` → `getByRole('button', { name: 'Nhận báo giá', exact: true })` and checks the five labelled fields inside `dialog#quote-dialog`. Proof is `03-header-quote-dialog.png`.
- **Mobile menu.** In a 390×844 context the drive clicks `page.locator('header').getByRole('button', { name: 'Menu' })`. It asserts that `#mobile-menu` is visible with every header link, then clicks `Liên hệ`. Proof is `06-mobile-menu-open.png` and `07-mobile-menu-lien-he.png`. A menu that never opens records `mobile-menu-navigates` as a failed precondition.
- **Crawl.** The drive visits every page reachable from `/` (depth 3). Proof is `crawl.json`, with per-page status, JS console errors, and same-origin asset errors; `crawl-complete` lists any expected page that was not visited.
- **Production redirects.** The drive reads `public/_redirects` (via `tests/helpers/cloudflare-rules.mjs`) and resolves each `destination`. Proof is `prod-redirects.json`.

## Gotchas

- `astro dev` injects the Astro dev toolbar, which has its own button named `Menu`. Always scope the hamburger to `header`, or the click hits a strict-mode violation.
- The dev server ignores `public/_redirects`. The 301s for the removed URLs (`/san-pham/ghe` → `/san-pham/ghe-cafe/`, the removed outdoor category `/san-pham/ban-ghe-ngoai-troi/` and its old product URLs → `/san-pham/`, `/studio/*` → `/`) are checked as configuration by `tests/dist/dist-catalog.test.mjs` (run by the static-build step), and `prod-redirect:*` checks their destinations render.
- Product pages link `/lien-he/?san-pham=<slug>`. Each such link gets its own `link:` check, but the crawl visits `/lien-he` once.
- Confirmed store facts are shown: the warranty and the consultation and warehouse hours are claims of `src/data/shop-policy.json`, rendered word for word through `src/config/site.ts`; the two workshops (xưởng, with their Google Maps links, in `src/config/site.ts`) are shown in the footer and on `/lien-he`. The shop has no delivery, assembly or showroom claims. There are no demo fallbacks.
- Do not shorten the 60s request timeouts: the first render after launch compiles every route.
- Image 404s show up both as `httpErrors` (`home-assets`) and as console `Failed to load resource` lines. JS console checks exclude the latter to avoid double-counting.
