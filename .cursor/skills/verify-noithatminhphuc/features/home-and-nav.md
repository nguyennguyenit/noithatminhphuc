# Home page and main navigation

The home page shows the Minh Phúc storefront (hero, category grid, featured products, blog preview, footer) and the floating header lets a visitor reach Sản phẩm, Bộ sưu tập, Blog, Liên hệ, category dropdowns, and the cart.

## Sub-features

- `home-render` loads `/` with brand title and the hero heading.
- `header-nav` shows Sản phẩm, Bộ sưu tập, Blog, Liên hệ on desktop.
- `mobile-nav` opens `#mobile-menu` from `#mobile-menu-toggle`.
- `internal-links` resolves every in-page internal `a[href^="/"]` without a 404.
- `no-js-errors` leaves the console and `pageerror` channel empty.

## How to get to it (user POV)

- Open `/` (logo in the header, or the site origin).
- Use the desktop header links, the Sản phẩm hover dropdown, or the mobile menu.
- Use footer product and support links, hero `Xem sản phẩm` / `Liên hệ tư vấn`, and in-body category/product/blog cards.

## Driving it with verify-helpers

Preconditions:

- Doctor reported `USABLE` for this `VERIFY_STATE`.
- Viewport starts at 1280×800, locale `vi-VN`.

- **Open home.** Go to `{VERIFY_BASE_URL}/`. Run `node .cursor/skills/verify-noithatminhphuc/helpers/drive.mjs --state "$VERIFY_STATE" --feature home-and-nav`. `GET /` is 200, `document.title` contains `Minh Phúc`, and `h1` contains `Nội thất đẹp`.
- **See header.** The header contains links named `Sản phẩm` (`/san-pham`), `Bộ sưu tập` (`/bo-suu-tap`), `Blog` (`/blog`), `Liên hệ` (`/lien-he`), plus logo `/` and cart `/gio-hang`.
- **Collect internal links.** Every `a[href]` that starts with `/` (skip `tel:`, `mailto:`, `#`, `/studio`) is requested. Follow a single redirect. `finalStatus` 404, or a redirect whose final path is `/404`, fails `no-internal-link-404s`.
- **Click primary nav.** From `/`, click each of Sản phẩm, Bộ sưu tập, Blog, Liên hệ and screenshot the destination (`03-nav-*.png`).
- **Open mobile menu.** Set 390×844, click `#mobile-menu-toggle`, screenshot `02-home-mobile-menu.png`. `#mobile-menu` is not `hidden`.
- **Watch the console.** `pageerror` count is 0 and Playwright console `error` count is 0 while driving home and nav.
- **Proof.** `evidence/<run-id>/home-and-nav/01-home-desktop.png` shows the hero and header. `internal-links.json` lists every pathname and status. `summary.txt` records PASS/FAIL per check. Helper exit code `0` only if every check passed.

## Gotchas

- Header `Bộ sưu tập` points at `/bo-suu-tap` and cart at `/gio-hang`. Those files do not exist under `src/pages/`. Treat 404 as a product bug, not an environment skip.
- Footer support links `/cau-hoi-thuong-gap`, `/chinh-sach-bao-hanh`, `/chinh-sach-giao-hang` also have no pages.
- Featured product cards on home link to `/san-pham/{product-slug}` (no category). Product detail lives at `/san-pham/[category]/[slug]`. The category route 404-redirects unknown slugs.
- Category fallback includes `Bộ sưu tập` → `/san-pham/bo-suu-tap`, which 404s when that category is missing in Sanity.
- Home references `/images/hero-living-room.jpg` and `/images/about-workshop.jpg`. Only `public/images/logo.png` is in the repo. Asset 404s are recorded separately from link 404s; still report them.
- `vercel.json` redirects `/san-pham` → `/san-pham/tat-ca` on Vercel. `astro dev` does not apply that redirect. Local `/san-pham` is `src/pages/san-pham/index.astro`. Do not call the local listing verified on production because of this.
- Empty Sanity is not a free pass: fallback cards still emit internal hrefs and those hrefs must not 404.
