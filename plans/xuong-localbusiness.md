# Xưởng + LocalBusiness + outdoor + robots/llms.txt

Status: in progress. Branch `mh/xuong-localbusiness` (base `origin/main` d654fa6). One PR, not merged until anh Nguyên approves (the workshop addresses came from anh Nguyên via Phương Đại).

## Outcome

- Two workshops (xưởng HCM, xưởng Hà Nội), one data source, shown in the footer and on `/lien-he/`, each with its Google Maps link; one `FurnitureStore` JSON-LD node each.
- The only hotline is 0799 169 486; 0905 041 035 and its Maps listing never appear (src or build).
- `/san-pham/ghe-xep/` title + H1 contain "ghế xếp cafe"; home / ghế cafe / bàn cafe keep their #28 keywords.
- The empty outdoor category is gone from the public site (301 to `/san-pham/`).
- `robots.txt` names the AI crawlers explicitly; `/llms.txt` summarises only real, indexable data.

Non-goals: Cloudflare bot management / AI crawl control (Thu Sương), wrangler.jsonc, env, CI, secrets, push/PR/merge. No geo, opening hours in JSON-LD, postal code, price claims, showroom.

## Where facts live (decision)

- `src/data/shop-policy.json` holds policy *claims* (one sentence each, `confirmedBy: "anh Nguyên"`); policy pages render from it.
- `src/config/site.ts` holds store facts (hotline, hours, the unconfirmed `locations`). The workshops replace `locations` there as `workshops` (name, street/locality/region, hotline, mapUrl), so addresses stay out of the claim schema (an address is not a one-sentence claim). The old unconfirmed office/warehouse list and `mapsHref()` (a Maps *search* URL) are removed: only the two given `maps.app.goo.gl` links may be used.
- Hotline of each workshop = `contact.hotline` (same number), not a second copy.

## Phase 1 — workshops data, footer, /lien-he/

Files: `src/config/site.ts`, `src/components/layout/Footer.astro`, `src/pages/lien-he.astro`, `src/components/home/HomeQuoteSection.astro` (drops the address branch whose heading "Đến ngồi thử trước khi đặt" invites a visit: contradicts `noShowroom`), `tests/copy-ledger.txt` (via `pnpm copy:accept`).

Tests:
- `tests/workshops.test.mjs` (unit): exact data (names, addresses, hotline, map URLs), "xưởng" wording, no "showroom".
- `tests/forbidden-contact.test.mjs` (unit) + `tests/dist/dist-workshops.test.mjs`: scan `src/` and the built output (static + `/lien-he` rendered by the Worker) for the forbidden number in phone shape (`0905`, `041 035`, `0905041035`, `+84 905…`; the matcher ignores hex ids such as the catalog UUID `…-090573a241da`), and every Google Maps URL found is one of the two links. Footer of every page and `/lien-he/` show both workshops with their map link.

## Phase 2 — JSON-LD per workshop

`src/lib/seo/json-ld.ts`: `workshopJsonLd(site, workshop)` → `FurnitureStore` {name, address PostalAddress {streetAddress, addressLocality, addressRegion, addressCountry "VN"}, telephone +84799169486, url `/lien-he/`, hasMap}. Emitted with `jsonLd()` on `/` and `/lien-he/`.
`tests/dist/dist-seo.test.mjs`: `FORBIDDEN_LD` keeps forbidding every other field; `FurnitureStore` / `PostalAddress` are allowed only as these two exact nodes, only on `/` and `/lien-he/`. `tests/seo-json-ld.test.mjs`: builder output exact.

## Phase 3 — titles / H1

Measured on a build of origin/main (`/tmp/xlb-base/dist`):

| Page | title | H1 |
| :-- | :-- | :-- |
| `/` | Bàn ghế cafe giá rẻ, đẹp cho quán \| Nội Thất Minh Phúc | Bàn ghế cafe giá rẻ, đẹp cho quán |
| `/san-pham/ghe-cafe/` | Ghế cafe giá rẻ, đẹp cho quán \| Nội Thất Minh Phúc | Ghế cafe giá rẻ, đẹp cho quán |
| `/san-pham/ban-cafe/` | Bàn cafe giá rẻ, đẹp cho quán \| Nội Thất Minh Phúc | Bàn cafe giá rẻ, đẹp cho quán |
| `/san-pham/ghe-xep/` | Ghế xếp giá rẻ, đẹp cho quán \| Nội Thất Minh Phúc | Ghế xếp giá rẻ, đẹp cho quán |

Only ghế xếp misses its keyword: `FOLDING_CHAIR_NAME` becomes "Ghế xếp cafe" (title, H1, breadcrumb, landing link). "giá rẻ" shipped in #28 and is not a topic of the content gate (`src/lib/blog/content-gate.ts`): left alone, no new price wording. Tests: `tests/dist/dist-titles.test.mjs` keyword per page.

## Phase 4 — outdoor category

Findings (origin/main):
- Generation: not from POS. `src/lib/catalog/taxonomy.ts` lists `ban-ghe-ngoai-troi` in `CATEGORY_ORDER`/`CATEGORIES`; `MODEL_MAP` maps no POS name to it, so `byCategory['ban-ghe-ngoai-troi']` is always `[]`. `[category].astro` builds the page from `CATEGORY_ORDER` with `noindex,follow` when empty; `astro.config.mjs` drops noindex pages from the sitemap.
- Visible to Google: live `GET /san-pham/ban-ghe-ngoai-troi/` = 200, `noindex,follow`, title "Bàn ghế ngoài trời giá rẻ, đẹp cho quán" (curl, 2026-12-05); not in the sitemap; BreadcrumbList JSON-LD only. Linked from the header menu, footer, catalog sidebar (`MENU_LINKS`), home/`/bo-suu-tap/` category grid ("Đang cập nhật mẫu") and `/bo-suu-tap/` meta description, `/theo-kieu-quan/` (shop type "sân vườn" pick). `_redirects`/`vercel.json` send its old product URLs to it.
- Decision: remove the category from the taxonomy (no route, no link anywhere), 301 `/san-pham/ban-ghe-ngoai-troi` and `/san-pham/ban-ghe-ngoai-troi/` (and old `/:slug` URLs) to `/san-pham/` in `public/_redirects` and `vercel.json`. The "sân vườn" shop type points to ghế xếp cafe + ghế cafe, without "dòng bàn ghế cafe ngoài trời" copy.
- Later POS outdoor items: a POS name no model alias knows is `unmapped` and the guard fails the build (the live deploy stays). Showing them needs a PR that adds a model alias and a category; tested in `tests/outdoor-category-removed.test.mjs`.
- Tests: unit (taxonomy, menu, redirects Cloudflare + Vercel, guard on an outdoor POS item); dist (no page, no link, not in sitemap, 301 one hop to a real page). Verify skill: menu list and ledger destinations updated.

## Phase 5 — robots.txt + llms.txt

- `public/robots.txt` stays a static file (copied to `dist/`, never routed by the Worker: `/robots.txt` is excluded from every redirect rule, tested). Keep the `*` group; add one group per AI crawler (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-User, Claude-SearchBot, anthropic-ai, PerplexityBot, Perplexity-User, Google-Extended, Applebot-Extended, CCBot, Amazonbot, Bytespider, cohere-ai, Meta-ExternalAgent, DuckAssistBot, MistralAI-User) with `Allow: /` + `Disallow: /api/`. Test: RFC 9309 group matching on the file; each bot has its own group, `/` and `/san-pham/` allowed, `/api/` disallowed, Sitemap line kept.
- `/llms.txt`: generated at build by a prerendered endpoint `src/pages/llms.txt.ts` (like `build-info.json.ts`) rather than a hand-written `public/llms.txt`, so categories come from the built catalog (non-empty, indexable) and claims/workshops from the data: no drift. Output file `dist/llms.txt`, a static asset (`text/plain` by extension); no `_redirects` rule matches it (tested). Content: H1, blockquote, H2 sections (Danh mục, Chính sách, Xưởng, Liên hệ). Test (dist): every URL exists in the build, each claim/workshop line equals the data, no outdoor, no forbidden number, no showroom/price.

## Risks

- `copy-ledger.txt` diff is large (new footer/contact copy, outdoor lines removed): review it.
- `_redirects` 301 for a path with no asset: same mechanism as the existing `/san-pham/tat-ca/` rule; checked by the rule simulator and on a local Worker (`wrangler dev --local`: 301 → `/san-pham/`), not on the deployment.
- `/llms.txt` charset: the live site serves robots.txt as `text/plain` without charset; the local Worker (wrangler 4.59.2) serves `/llms.txt` as `text/plain; charset=utf-8`. The deployment's header is not verified.

## Verification

Per phase: unit + dist tests; fail→pass evidence against a build of origin/main in `/tmp/xlb-base` → `~/mh-posts/_evidence/xuong-localbusiness/regression.txt`. Final gate on the final SHA: `pnpm test`, `pnpm test:build`, `pnpm check`, `verify.mjs prove` (VERIFY_PORT=4411, VERIFY_MOCK_PORT=4412) → `final.txt`.
