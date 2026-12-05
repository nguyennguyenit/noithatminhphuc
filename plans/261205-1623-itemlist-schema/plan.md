---
title: "ItemList JSON-LD trên hub /san-pham/ và các trang danh mục có mẫu"
description: "Thêm ItemList liệt kê đúng các mẫu đang hiển thị; bỏ qua danh mục rỗng (noindex); FAQPage /lien-he bỏ qua"
status: in-progress
priority: P2
effort: "2h"
tags: [seo, json-ld, catalog, dist-test]
created: 2026-12-05
---

# ItemList JSON-LD cho catalog

Branch `mh/itemlist-schema`, base `origin/main` `0c337cc6074e90a20d7c95ccff0e96f6ba1ed144`.

## Files

| File | Change |
| :-- | :-- |
| `src/lib/seo/json-ld.ts` | `itemListJsonLd(site, models)` + type `ItemListLd` |
| `src/components/product/CatalogView.astro` | inline `<script type="application/ld+json">` từ `listed` khi `listed.length > 0`, kèm `data-copy-template={jsonLdTemplate(schema)}` (cùng kiểu Breadcrumb/Product) |
| `tests/seo-json-ld.test.mjs` | unit: keys, position 1..n, URL canonical, name = title |
| `tests/dist/dist-itemlist.test.mjs` | dist tests (mới) |
| `tests/copy-ledger.txt` | `pnpm copy:accept`: thêm dòng `jsonld: ItemList.itemListElement[].@type: ListItem` (name/position/numberOfItems đều marked `[catalog]` nên không vào ledger) |
| `README.md` / `docs/` | không đổi (không đổi command/hành vi người dùng) |

## Shape

```json
{
  "@context": "https://schema.org",
  "@type": "ItemList",
  "numberOfItems": 29,
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "url": "https://www.noithatminhphuc.com/san-pham/ghe-cafe/ghe-cnc/", "name": "Ghế CNC" }
  ]
}
```

- Không `sku`, `availability`, `brand`, `offers`, `AggregateOffer`, `FurnitureStore`, `LocalBusiness`, giờ mở cửa: `FORBIDDEN_LD` trong `tests/dist/dist-seo.test.mjs` giữ nguyên.
- `url` = `canonicalUrl(site, productPath(model))` (helper của Product/Breadcrumb: www, dấu `/` cuối).
- `name` = `catalog(model.title)`: title công khai đã chuẩn hoá (`src/lib/catalog/normalize.ts` bỏ BQ/BTD/HL/PAK), giống `productJsonLd`; không dùng tên POS thô.
- `position`, `numberOfItems` marked `catalog()` (số đếm từ catalog) để catalog đổi không làm đổi ledger.
- Thứ tự = thứ tự DOM ban đầu của `[data-product-item]` (`listed`, sort "Mới nhất").

## Pages

- `/san-pham/` (hub: mọi mẫu theo `NAV_CATEGORIES`).
- `/san-pham/<category>/` có ≥1 mẫu.
- Bỏ qua: danh mục 0 mẫu (build `noindex,follow`, hiện là `ban-ghe-ngoai-troi`): cùng điều kiện `models.length === 0` của `[category].astro`. Các trang khác (home, sản phẩm, blog, policy, /lien-he…) không có ItemList.

## Dist tests (`tests/dist/dist-itemlist.test.mjs`)

1. Đúng 1 ItemList trên hub và mỗi danh mục indexable; 0 trên danh mục noindex/rỗng và mọi trang HTML khác.
2. `numberOfItems` = `itemListElement.length` = số `[data-product-item]` render trên trang = `[data-product-count]`.
3. Mỗi ListItem: keys đúng `@type, position, url, name`; position 1..n; url = `${SITE}/san-pham/<cat>/<slug>/`, tồn tại trong build, theo đúng thứ tự href của thẻ sản phẩm; name = h3 của thẻ tương ứng; không có `\b(BQ|BTD|HL|PAK)\b`.
4. Keys ItemList đúng `@context, @type, itemListElement, numberOfItems`; JSON không khớp `FORBIDDEN_LD` (cùng regex với dist-seo).
5. Hub liệt kê đủ mọi trang sản phẩm đã build (29), mỗi mẫu một lần.

Regression: build trên tree cũ (origin/main) + chạy file test mới → phải fail; build head mới → pass.

## FAQPage /lien-he: BỎ QUA

Lý do: (1) `/lien-he` render on demand trong Worker, ngoài luồng dist static; (2) câu trả lời FAQ dùng chung (`src/config/site.ts`) có thể chứa cam kết chính sách cần đối chiếu `shop-policy.json`, có nghi ngờ thì bỏ theo yêu cầu; (3) Google chỉ hiện rich result FAQ cho site chính phủ/y tế từ 08/2023, lợi ích thấp. Không làm.

## Phases / commits

1. `docs(plan): ...` (file này)
2. `feat(seo): ...` builder + wiring + unit test + ledger
3. `test(dist): ...` dist tests ItemList

## Verify

`pnpm test`, `pnpm test:build`, `pnpm check`, build + `pnpm test:dist`, `verify.mjs prove`, tất cả qua `ak host gate --min-free-gb 8`.
