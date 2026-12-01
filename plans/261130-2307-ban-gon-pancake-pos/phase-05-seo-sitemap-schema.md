---
phase: 5
title: "SEO: sitemap, schema, validator, Lighthouse"
status: completed
priority: P1
effort: "chưa ước"
dependencies: [4]
---

# Phase 05: Sitemap, Product + Offer, BreadcrumbList, Organization, GA4, Lighthouse

## Goal
`dist/` có sitemap đúng tập URL công khai dưới `https://www.noithatminhphuc.com`; mỗi trang sản phẩm đúng 1 `Product` + `Offer` hợp lệ; test tự động trên `dist`; lệnh Lighthouse SEO cụ thể.

## Quyết định
- **Offer đơn**, không `AggregateOffer` (Google: "Don't use AggregateOffer to describe a set of product variants" — Fable §5, researcher-02 §4). `Offer { price: priceFrom, priceCurrency: "VND", url: canonical, itemCondition: NewCondition }`. Không `availability` (không lộ tồn), không `brand`.
- `Product { name, image[], description (câu thật: tên + danh mục + giá từ), url, offers }`; `BreadcrumbList` (Trang chủ › Bàn ghế cafe › Danh mục › Mẫu).
- **Organization** (name, url, logo, telephone `+84799169486`) thay LocalBusiness tới khi anh xác nhận địa chỉ + giờ (Q6); có địa chỉ thật → `FurnitureStore` (LocalBusiness) chỉ với trường có thật.
- Kiểu compile-time: `schema-dts` (devDependency); validator = `node:test` trên `dist` (không dùng `structured-data-testing-tool` — bỏ bảo trì).
- GA4: `PUBLIC_GA4_ID` (đã có chỗ trong `BaseLayout.astro:26`) + CSP cho phép; GSC xác minh bằng DNS (anh làm, không code).

## Files
- Create: `src/lib/seo/json-ld.ts` (`productJsonLd(model, url)`, `breadcrumbJsonLd(items)`, `organizationJsonLd()`; xuất qua `jsonLd()` escape `<`), `tests/seo-json-ld.test.mjs`, `tests/dist/dist-seo.test.mjs`, `scripts/serve-static.mjs` (server tĩnh loopback cho Lighthouse), `scripts/lighthouse-seo.sh`.
- Modify: `src/pages/san-pham/[category]/[slug].astro`, `src/components/common/Breadcrumb.astro`, `src/layouts/BaseLayout.astro` (canonical từ `Astro.site`, không `Astro.url.href`), `src/pages/index.astro` (bỏ JSON-LD template), `astro.config.mjs` (`site` = `PUBLIC_SITE_URL` **chỉ khi** `VERCEL_ENV !== 'production'`, mặc định www; test: production + `PUBLIC_SITE_URL` lạ → vẫn www), `package.json` (devDeps `schema-dts`). <!-- Red Team: site override -->

## Tests Before (đỏ trước)
1. `seo-json-ld`: Product có `offers["@type"]==="Offer"`, `price` số = `priceFrom`, `priceCurrency==="VND"`, không có key `availability|brand|AggregateOffer`; breadcrumb `position` 1..n liên tục.
2. `dist-seo` (sau build mặc định, đọc `.vercel/output/static/`): mỗi trang sản phẩm có **đúng 1** `Product`; `offers.price` = `data-price-from`; `offers.url` = `<link rel=canonical>` = `https://www.noithatminhphuc.com/san-pham/<cat>/<slug>/`; mọi URL trong BreadcrumbList tồn tại trong output; không trang nào có `AggregateOffer`.
3. `dist-seo` sitemap: tập `<loc>` sản phẩm (= khớp `/san-pham/<cat>/<slug>/`) **bằng đúng** tập từ map (29); mọi `loc` bắt đầu `https://www.noithatminhphuc.com/`; không `loc` `/blog/` khi chưa có bài; `robots.txt` trỏ sitemap www.
4. Canonical: mọi HTML trong `dist` có đúng 1 canonical, host www.

## Lighthouse SEO (lệnh cụ thể)
```bash
PUBLIC_SITE_URL=http://127.0.0.1:4380 env -u PANCAKE_POS_SHOP_API_KEY pnpm build   # build đo riêng (canonical cùng host)
node scripts/serve-static.mjs .vercel/output/static 4380 &   # ghi PID, kill sau khi đo
for p in / /san-pham/ /san-pham/ghe-cafe/ /san-pham/ghe-cafe/ghe-camping/ /bo-suu-tap/; do   # /lien-he còn SSR tới đợt lead → đo ở phase 09
  CHROME_PATH="$(node -e "console.log(require('playwright').chromium.executablePath())")" \
  pnpm dlx lighthouse@13.6.0 "http://127.0.0.1:4380$p" --only-categories=seo --output=json \
    --output-path="$E/lh$(echo $p | tr / _).json" --chrome-flags="--headless=new"
  jq -e '.categories.seo.score == 1' "$E/lh$(echo $p | tr / _).json"   # exit 0 = 100
done
```
(`require('playwright')` chạy trong `.cursor/skills/verify-noithatminhphuc`.) Build đo xong phải build lại mặc định trước test 2–4. Số đo cục bộ ≠ live: SEO 100 trên live đo lại sau deploy anh duyệt (`https://www.noithatminhphuc.com/...`, cùng lệnh). Chưa đo = ghi "chưa đo".

## Tests After
`pnpm test` 0; `pnpm test:dist` 0; Lighthouse 5 trang tĩnh `score==1` (cục bộ); `/lien-he`, `/cam-on`, trang chính sách đo ở đợt tương ứng.

## Risk
- Merchant listing có thể không đủ điều kiện (không checkout) — chỉ nhắm product snippet. Rich Results Test là bằng chứng phụ sau deploy.
