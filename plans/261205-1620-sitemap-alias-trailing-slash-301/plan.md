# Sitemap alias + trailing-slash 301

Status: in progress · Branch `mh/sitemap-alias-slash-301` · Scope approved by Trà 05/12 16:18.

## Cause (measured 05/12 on the live host and in the repo)

- `curl https://www.noithatminhphuc.com/sitemap.xml` → 404; `/sitemap-index.xml` → 200. `@astrojs/sitemap` writes only
  `sitemap-index.xml` + `sitemap-0.xml`; nothing serves the conventional `/sitemap.xml`.
- `/blog` and `/blog/` both answer 200 (same HTML, canonical `/blog/`): no redirect normalises the slash-less form, so
  every page has two crawlable URLs. On Cloudflare static assets the default `html_handling` would answer `/x` with a
  307 (temporary), not a 301 (measured with `wrangler dev` below).
- Internal links without the slash (`secondaryLinks` in `src/config/site.ts`, Footer, home sections, breadcrumbs,
  `theo-kieu-quan` CTA, product "Liên hệ" link) point at the non-canonical form.

## Approach

1. `public/_redirects`: `/sitemap.xml /sitemap-index.xml 301` (static).
2. Slash 301s, never matching a file with an extension or an on-demand route:
   - static lines for the fixed pages: `/san-pham`, `/bo-suu-tap`, `/cong-trinh`, `/theo-kieu-quan`, `/blog`,
     `/chinh-sach-giao-hang`, `/chinh-sach-bao-hanh`;
   - placeholders for the catalog (rebuilt by cron, slugs change): `/san-pham/:category /san-pham/:category/ 301`,
     `/san-pham/:category/:slug /san-pham/:category/:slug/ 301`, placed after the outdoor rules (first dynamic wins);
   - no `/blog/:slug`: the ledger pins removed demo posts `/blog/<x>` to a plain 404 (no 301→404). Blog posts get a
     static line when published; the dist test names the missing line.
   - no rule for `/lien-he` or `/api/*` (Worker routes; `tests/security-headers.test.mjs`). `/lien-he` keeps its
     canonical tag; internal links move to `/lien-he/`.
3. Links: every internal href to a page ends with `/` (`/lien-he/?san-pham=<slug>` included); Header `active` values
   follow.
4. `vercel.json` `redirects`: the same behaviour in Vercel syntax, specific rules before the generic catalog ones.

## Files

`public/_redirects`, `vercel.json` (redirects only), `src/config/site.ts`, `src/components/layout/Footer.astro`,
`src/components/home/{ProjectsSection,ShopTypesSection}.astro`, `src/pages/{cong-trinh,theo-kieu-quan,lien-he}.astro`,
`src/pages/blog/{index,[slug]}.astro`, `src/pages/san-pham/[category]/[slug].astro`,
`tests/helpers/cloudflare-rules.mjs` (`locationFor`: placeholders substituted),
`tests/cloudflare-static-rules.test.mjs`, `tests/dist/dist-catalog.test.mjs`, a vercel redirect source test,
verify drives that assert `/lien-he` pathname, `prod-redirects` drive (placeholder destinations).

## Regression tests

- source: `/sitemap.xml` → `/sitemap-index.xml`; each slash-less page → its slash form; files (`/robots.txt`,
  `/sitemap-index.xml`, `/sitemap-0.xml`, `/catalog-public.json`, `/build-info.json`, `/images/x.png`,
  `/san-pham/x.json`?) → null; old cases kept; on-demand paths still null; vercel.json mirrors `_redirects`.
- dist: every built page's slash-less path lands on that page in one hop; no static file (any extension) is matched by a
  rule; each placeholder rule is used by a built page; destinations exist (sitemap file accepted); no internal link
  without a trailing slash.
- empirical: `wrangler dev` on the build, curl status + Location before (main `_redirects`) and after.

## Risks

- Cloudflare matching must be exact on the trailing slash, else `/blog /blog/` loops: proved with `wrangler dev`.
- Query string kept on redirect: proved with `wrangler dev`.
- Vercel `:category` with strict matching (no optional trailing slash): checked with `@vercel/routing-utils` if reachable.
- Unknown `/san-pham/<x>` → 301 → 404 (one extra hop before the 404): accepted, the catalog is cron-built.

Rollback: revert the commits; no data or infra state.
