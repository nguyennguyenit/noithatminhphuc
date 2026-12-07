# Nội Thất Minh Phúc — noithatminhphuc.com

Astro 5 site for Bàn ghế cafe Minh Phúc. Every page is prerendered except `/lien-he` (rendered on demand for its form endpoint) and three machine endpoints under `/api/` (rebuild). The product catalog is read from Pancake POS at build time, grouped into the models pinned in `src/lib/catalog/model-map.ts` and checked by a guard: a POS error, an empty or unknown catalog, a price jump or an outside image host fails the build, so the previous deployment stays live.

## Shop policy

`src/data/shop-policy.json` is the only source of the shop's policy claims (each with `confirmedAt` and `confirmedBy: "anh Nguyên"`) and of the policy pages that list them. `src/lib/shop-policy/shop-policy.ts` checks it with a strict schema when the build loads it (an error names the field, e.g. `claims.warranty.confirmedAt: Required`) and exposes `claimText(id)` (`ClaimId` is the literal union of the JSON keys, so a mistyped id fails `astro check`), `policyPage(topic)` and `policyTopics`. `src/pages/chinh-sach-[topic].astro` renders `/chinh-sach-giao-hang/` (delivery: nationwide, shipping paid by the customer, pre-assembled, inspect before accepting, COD, deposit, the fixed factory price, no showroom, call before visiting the workshop, hours) and `/chinh-sach-bao-hanh/`, titled "Chính sách đổi trả và bảo hành" (return and refund only when reported on delivery, free exchange of goods faulty through the shop or unlike their description, 1-year warranty for manufacturing defects only, paid repair of damage from use) from the data; the footer links them. A claim no page lists is read by the content gate only: `madeToOrder` (wooden furniture and sofas are made to the customer's design). `tests/dist/policy-pages.test.mjs` checks the built article text equals the data. To change a policy, change the JSON in a PR.

The rest of the site shows the same sentences, word for word, through `src/config/site.ts`: the hours lines (footer, home, `/lien-he`) are the `consultationHours` and `warehouseHours` claims, the exchange and warranty FAQ answer on `/lien-he` is the `bao-hanh` page's claims, the price FAQ answer quotes `onePrice` (the quote gives the total by quantity; the unit price does not change with it), the warranty item of the home reasons and of the service band is `warranty` + `freeDefectExchange`, and the header's warranty terms are read from the `warranty` claim ("Bảo hành <terms>.", else the build fails). `tests/policy-claims-single-source.test.mjs` fails when a claim sentence, a quantity of a claim ("1 năm" in any form) or a time range of a claim (8h–20h, 8:00 – 20:00, …) is written anywhere else under `src/` (blog posts excepted: the content gate reads them, see Blog); what it looks for is derived from the JSON, so a new claim is guarded with no test change.

## Catalog source

| Where | Source |
| :-- | :-- |
| Production (`DEPLOY_ENV=production`, or `VERCEL_ENV=production`) | live POS (`PANCAKE_POS_SHOP_API_KEY`, required), compared with the committed snapshot; `PUBLIC_SITE_URL` ignored |
| Dev, CI, preview | committed snapshot `src/data/catalog-snapshot.json` (public fields only, no key) |
| Escape hatch | `CATALOG_SOURCE=snapshot` forces the snapshot (warned in production) |

The snapshot is regenerated without a key from a recorded POS read: `node tests/fixtures/pos/replay-public-variations.mjs` (see `tests/fixtures/pos/README.md`). `scripts/catalog.mjs` checks a catalog, writes a snapshot from POS, or lists product URLs (header of the file).

Every build also publishes `/catalog-public.json` (the snapshot format) and `/build-info.json` (`schemaVersion`, `builtAt`, `catalogSource`, `catalogFetchedAt`, `catalogHash`, `variationCount`, `models[{slug, priceFrom}]`). A production build compares POS with the live `/build-info.json` (the deployed prices, merged over the snapshot); when that file cannot be read it compares with the snapshot and logs `baseline=snapshot (live build-info: <reason>)`.

`/llms.txt` (llmstxt.org) is prerendered by `src/pages/llms.txt.ts` from the same data: the categories that have models (and the ghế xếp cafe landing while it has models), the policy pages with their claims from `src/data/shop-policy.json`, the two workshops and the contact details from `src/config/site.ts`; no prices. `public/robots.txt` allows the named AI crawlers (one group each, `/api/` disallowed; `tests/robots-ai-bots.test.mjs`); bot management on Cloudflare is configured there.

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

## Blog

One Markdown file per post: `src/content/blog/<slug>.md` (directly in that folder: the collection loads `*.md` one level deep, a file in a subfolder is not a post), the file name equal to `slug`. Frontmatter (checked by `src/lib/blog/schema.ts`, a wrong field fails the build):

| Field | Value |
| :-- | :-- |
| `title`, `description` | text; `seoTitle` (optional) replaces `title` in `<title>` |
| `slug` | kebab-case, equal to the file name |
| `publishedAt`, `updatedAt` | date (`2026-12-01`) or empty; shown and put in `BlogPosting` only when set; the list is newest first, undated last |
| `intent` | `commercial` or `informational` |
| `sources` | at least one URL |
| `relatedProducts` | catalog model slugs (`node scripts/catalog.mjs urls`, last part); shown as product cards. An unknown slug fails the build |
| `faq` | optional `[{ q, a }]`, shown under the post with the shared FAQ block. A "Câu hỏi thường gặp" section written in the body stays plain Markdown (use one or the other) |
| `image` | optional link-preview image, a site path or an https URL |
| `draft` | `true` by default |

**Drafts** (`draft: true`) are loaded but never built: no page, not in `/blog/`, not in the sitemap, and the content gate skips them, so a post can be merged with `[CẦN XÁC NHẬN: …]` placeholders. `/blog/` stays `noindex` (and out of the sitemap) until the first post is published. Body images need `width` and `height` (`tests/dist` checks every `<img>`), so write them as HTML.

**Content gate** (`checkPublishedPost` in `src/lib/blog/content-gate.ts`): to publish, set `draft: false`. The build then fails, listing file, rule and text, on the few things below. The gate separates two kinds of text. **Trade knowledge** is everything a post teaches: market prices, materials and styles, another seller's warranty, the opening hours of the reader's café, payback sums, maintenance periods; it is not compared with the shop's policy, so a post is free to give the numbers, tables and direct answers that SEO, AEO and GEO want. **Shop voice** is where the post speaks for Minh Phúc; there it may not invent what the shop promises. Check a post before pushing with `pnpm build` (or `pnpm test` for the gate's own tests).

Shop voice is:

- a sentence that names the shop ("Minh Phúc", "noithatminhphuc", "chúng tôi", "chúng mình", "bên mình", "bên em", "bên tôi", "shop") and every sentence after it in the same paragraph, list item, table cell or frontmatter string. "shop" as any shop names no one: "nhiều shop", "các shop", "coffee shop", "mở shop", "shop khác";
- the list items and table cells right after such a paragraph ("Minh Phúc cam kết:" and its bullets, "Bảng phí của Minh Phúc:" and its table), the list nested under a list item naming the shop, and the cells after a cell naming the shop in its table row;
- the whole section under a heading that names the shop, down to the next heading of the same or a higher level;
- the answer of a frontmatter FAQ whose question names the shop.

What fails anywhere in a post:

| Rule | What |
| :-- | :-- |
| `placeholder` | a `[CẦN XÁC NHẬN ...]` placeholder, in any case or spacing, cut between blocks, or only in the Markdown file (a comment, an `alt`). Prose "cần xác nhận kích thước" without the `[` passes; a link whose text starts with the words fails (reword the link text) |
| `fabricated` | leftovers of the old template and addresses the shop does not show (`ANYWHERE_PATTERNS` in `tests/helpers/fabricated-content.mjs`: "Coffee Oak", "Van Phuc City", "T2 - CN", ...) |
| `policy-not-offered` | a phrase of a service the shop does not offer, from `notOffered: [{ id, phrases }]` of `src/data/shop-policy.json` (today the showroom the shop does not have, as invitations to visit it: "ghé showroom", "đến showroom", "tham quan showroom", "địa chỉ showroom", "showroom Minh Phúc"; only the owner adds entries). "Không có showroom." and another seller's showroom pass |
| `policy-claim` (bare terms) | a sentence with no subject that opens with a policy term ("bảo hành", "đặt cọc", "giao hàng", "trả hàng", "mở cửa", ...) and gives a number the data does not write: "Bảo hành 2 năm.", "Đặt cọc 30%." read as the shop's terms on the shop's site. Give the sentence its subject and it is trade knowledge: "Nhiều xưởng bảo hành 2 năm." passes. So does a question ("Bảo hành 12 tháng có đủ không?"), and a list item, a table cell or an FAQ answer, whose subject is the line above, the row or the question |

What fails in shop voice only:

| Rule | What | Fails | Passes |
| :-- | :-- | :-- | :-- |
| `fabricated` | a promise or product claim the shop cannot back up (`SHOP_VOICE_PATTERNS`: "miễn phí", "freeship", "trọn đời", "24/7", "N năm kinh nghiệm", "gỗ tự nhiên", "chuyên gia", "lắp đặt tận nơi", stock wording, "toàn quốc" with no delivery or sales verb before it or with a count or a ranking in between, "miễn phí" other than "đổi trả miễn phí" in a sentence giving the `freeDefectExchange` condition (a fault of the shop or of manufacture, goods unlike their description; `src/lib/shop-policy/free-defect-exchange.ts`), ...) | "Minh Phúc tư vấn miễn phí.", "Minh Phúc đổi trả miễn phí.", "Thương hiệu số 1 toàn quốc.", "Minh Phúc giao hàng nhanh nhất toàn quốc." | "Chúng tôi tư vấn và giao hàng toàn quốc.", "Minh Phúc đổi trả miễn phí nếu hàng lỗi do Minh Phúc hoặc không giống mô tả." |
| `policy-claim` | what the shop says it does not have, written without a negation ("không chỉ có ..." is no negation; a question affirms nothing) | "Shop có showroom ở Hà Nội.", "Minh Phúc có giá sỉ." | "Minh Phúc không có showroom, khách ghé xưởng xem hàng.", the FAQ "Minh Phúc có showroom không?" |
| `policy-claim` | a period, hours, a share, a sum or a distance next to a claim's own words that the data does not write | "Minh Phúc bảo hành 2 năm.", "Shop nhận cọc 30%.", "Kho mở cửa 7h–22h." | the data's values in any notation: "bảo hành 12 tháng", "kho mở cửa 8 giờ sáng đến 8 giờ tối" |
| `policy-number` | a value in a sentence with a service word ("giao", "ship", "vận chuyển", "cước", "đổi", "trả", "hoàn", "bảo hành", "cọc", "thanh toán", "giảm", "giá", "phí", "ưu đãi", "khuyến mãi") that no claim on that service writes | "Shop giao trong 24 giờ.", "Minh Phúc hoàn tiền 100%.", "Minh Phúc đổi trả trong 1 năm." (the warranty period is not an exchange period; the exchange has none) | "Minh Phúc bảo hành 12 tháng cho lỗi sản xuất, sửa chữa trong 1 năm." |
| `policy-number` | a price that is neither a catalog price of the build (with "giá" in its clause) nor named a market reference ("tham khảo" or "thị trường" in a sentence that does not name the shop and has no delivery, installation or deposit word) | "Minh Phúc có ghế giá 99.000đ." when no model has that price, "Minh Phúc bán ghế giá tham khảo 99.000đ.", "Phí ship tham khảo 200.000đ." | "Bộ mini giá tham khảo 400.000–900.000 đồng." |

A claim of `src/data/shop-policy.json` may be written word for word or in the writer's own words; the gate compares values, not wording. A new claim (a longer warranty, a delivery time, a discount) goes into `src/data/shop-policy.json` with the owner's confirmation, never into a post. Numbers are read by `src/lib/shop-policy/number-tokens.ts` (digits, grouped digits, decimals, numbers in words; the units h, giờ, ngày, tuần, tháng, năm, %, đ, đồng, k, nghìn, tr, triệu, tỷ, km); a number with any other unit is never compared ("Bàn rộng 120 cm.", "Khung inox 304.").

How it reads a post: the body as rendered HTML (`entry.rendered.html`, made by Astro's own Markdown pipeline) parsed by `node-html-parser`; each block element (paragraph, list item, heading, table cell, quote, ...) is a block, inline markup is transparent, so `Đặt <em>cọc</em>` reads "Đặt cọc". Frontmatter strings (title, seoTitle, description, FAQ) are one plain-text block each. Invisible characters are matched both removed and as a space.

Not covered (the gate is a safety layer for our own writers, not adversarial-proof): a promise that never names the shop outside a shop section and is no bare term ("Tư vấn miễn phí." alone, the sentence before the one naming the shop, "mình" for the shop), a table column under a header cell naming the shop, a term and its value in two table cells ("Bảo hành" and "3 năm"), a sum with no service word ("ghế chỉ 50.000đ"), a policy sentence with no number ("Đổi trả dễ dàng."), a negation of what the shop does offer, policy words in attributes (`<img alt>`, `title`), lookalike letters. The reviewer of a post still reads its shop sections against `src/data/shop-policy.json`.

`tests/policy-claims-single-source.test.mjs` does not scan `src/content/blog/`: a post may write "sau 1 năm sử dụng" or "lau ghế 7 ngày một lần" as trade knowledge, and the gate compares its shop voice with the data at build time.

## Visible copy ledger

`tests/copy-ledger.txt` lists every distinct line of copy the built pages show or say, sorted by code point, one per line: body text grouped as it reads (a sentence and the link inside it are one line; a column of links is one line per link), noscript, template and svg text included; every attribute of every element, a script, a stylesheet, a meta and a link included, as `<name>: …` (`alt: …`, `aria-label: …`, `title-attr: …`, `placeholder: …`, `data-quote-product: …`, a script's `data-message: …`, the `value` of an input button, a text field or a datalist option) except the technical keys and values listed below; a `style` attribute as the strings of its declarations, `style: …` (a custom property a `content: var(…)` shows); the head as `title: …` and every meta but the technical ones as `meta description: …`, `og:…: …`, `twitter:…: …`; every JSON-LD value as `jsonld: <key path>: …` (`jsonld: Product.offers.priceCurrency: VND`); the strings of every script as `script: …` and of every stylesheet's declarations as `css: …` (font names aside), inline or loaded from the site's own origin (`./a.js`, `/a.js` or the site's URL written out, resolved against the page's URL), since what a script or a style may show sits in its strings. The pages are the static ones and the on-demand `/lien-he`, which `pnpm test:dist` and `pnpm copy:accept` render with the built Worker under `wrangler dev --local` (temporary config outside the repo, no variables, no network: `tests/helpers/render-on-demand.mjs`). `tests/dist/copy-ledger.test.mjs` fails when the build shows a line the file lacks, or lacks a line the file lists, and prints each `+` / `-` line with the pages that show it. It replaced the fabricated-claim deny-list on the site: a new sentence fails whatever its wording, so it reaches a reviewer instead of slipping past a pattern ("Có show room."). `tests/dist/copy-ledger-covers-old-guard.test.mjs` compares it with the source scan it replaced, on the same sources (`src/pages`, `src/components`, `src/layouts`, ...) and the same build: every piece of that source text a page shows must be in the ledger, and a claim written into it, or into a new `data-*` attribute or `style` declaration of any element those sources write (a script, a stylesheet, a meta too), must change the ledger or fail a mark check. That test keeps its own list of what may stay unread, with reasons; it does not ask the ledger's code.

What the ledger leaves out, each for what the value is (no element and no attribute is left out whole for its tag; `tests/helpers/copy-ledger-technical.mjs` and `copy-ledger-strings.mjs` hold the lists):

| Left out | Why |
| :-- | :-- |
| Attribute keys `class`, `id`, `slot`, `part`, `is`, `nonce` | a hook for styles or scripts |
| `href`, `src`, `srcset`, `action`, `formaction`, `poster`, `cite`, `ping`, `data`, `xmlns`, `itemtype`, `itemid`, ... | a URL the browser fetches or goes to |
| `type`, `name`, `rel`, `role`, `for`, `charset`, `http-equiv`, `property`, `itemprop`, `lang`, `media`, `sizes`, `loading`, `crossorigin`, `integrity`, ... | a keyword, a key or a reference the browser interprets |
| `width`, `height`, `min`, `max`, `step`, `colspan`, ...; `hidden`, `disabled`, `checked`, `async`, `defer`, ... | a number; a boolean state |
| `aria-hidden`, `aria-expanded`, `aria-controls`, `aria-labelledby`, ... (not `aria-label`, `aria-description`, `aria-valuetext`, `aria-placeholder`, `aria-roledescription`) | an accessibility state or reference |
| svg `d`, `viewBox`, `fill`, `stroke`, `transform`, ... | geometry and paint |
| `value` of a hidden, checkbox, radio, image or file input, of a select option, of a button | sent with the form, never shown |
| A meta's `content` as an attribute | read once, as `meta <name>: …` |
| Meta `viewport`, `robots`, `generator`, `theme-color`, `format-detection`, site verification codes, ...; a meta with no name (`http-equiv`, `charset`) | an instruction to a browser, a crawler or a tool |
| A URL meta (`og:url`, `og:image`, `twitter:image`, ...) or JSON-LD key (`url`, `image`, `item`, `logo`, `@id`, `sameAs`, `@context`, ...) holding one absolute URL | a link; anything else under that key is read |
| `data-copy-template*` | the template of another piece of copy; the mark check verifies the copy fits it |
| `data-catalog` that is empty or `true` | the flag on an element whose text is a catalog value |
| `data-gallery-thumb` holding one absolute URL | the image URL the gallery script puts in `<img src>` |
| CSS strings in a selector, an at-rule prelude, a `url()`, `font-family`, `src`, `syntax`, `font-feature-settings`, `font-variation-settings`, `--font-*`; CSS comments; script and CSS code outside strings | not shown |
| Scripts and stylesheets of another origin (Google Fonts) | not the site's |

Catalog values (model names, prices, option labels, model counts, image numbers) are left out of the ledger by position, so a POS price refresh never changes it. An element that only shows catalog text carries `data-catalog` (body text only: it hides nothing in the head or in an attribute). Copy that mixes fixed words with catalog values is built with `copyText` and `catalog()` (`src/lib/copy-text.ts`); next to the text the page writes its template, the same text with `[catalog]` where each value sits: `data-copy-template` on the element, the meta or the JSON-LD block, `data-copy-template-<name>` for attribute `<name>` (`copyAttribute()`: an alt, the quote dialog's `data-quote-product`, the prices and order a script sorts by). The ledger records the template when the text fits it, else the text as it is, so `meta description: Ghế cafe Minh Phúc: [catalog] mẫu, giá từ [catalog]. Hotline, Zalo 0799 169 486.` keeps every fixed word and digit, and a sentence added to it is a new line. The footer's year is `buildYear()` and reads `[năm build]`, so the ledger does not change on 1 January. Another test of the same file fails when a model title or a price reaches the ledger unmarked, when a `data-catalog` element or a template's `[catalog]` holds anything but a model title, an option label of the built catalog, a price or a count, or when a template does not fit its text.

Changing copy: edit, `pnpm build`, `pnpm copy:accept` (refuses a missing or stale build, one whose Worker cannot render `/lien-he`, or one with no copy), commit `tests/copy-ledger.txt` with the change. Reviewing a PR: read the diff of `tests/copy-ledger.txt`; every `+` line is copy visitors or crawlers will read, so a claim about the shop (warranty, delivery, payment, showroom, hours) must match `src/data/shop-policy.json`, and a `-` line is copy that disappears. `/lien-he` is read as a deployment without `FORMSPREE_ENDPOINT` shows it (with the "form disabled" notice). Not in the ledger: how often or where a line appears (a set of lines across the site), and whether a marked count or price is the right one for its page (the mark checks only that it is a count or a price).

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
| `pnpm copy:accept` | Rewrite `tests/copy-ledger.txt` from the last build (see "Visible copy ledger"); refuses a missing or stale build |
| `pnpm catalog:check` | Guard the committed snapshot |
| `scripts/lighthouse-seo.sh <dir>` | Local Lighthouse SEO of 5 static pages |

The three test commands go through `scripts/test-nonempty.mjs`: a test file with 0 tests, or any skipped, todo or cancelled test or suite, fails them.

Verification suite (browser journeys + static build): `.cursor/skills/verify-noithatminhphuc/SKILL.md`.
