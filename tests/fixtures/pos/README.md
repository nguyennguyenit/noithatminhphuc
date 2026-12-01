# POS test fixtures

Test data only. Never publish these files or copy them into `src/data/`.

- `openapi-variations-list-example.json`, `openapi-shops-list-example.json`, `openapi-shop-get-example.json`: response examples copied verbatim from the official Pancake POS Open API docs, read on 2026-12-01:
  - https://pos.pancake.vn/developers/api/en/product.md ("Product list", `GET /shops/{SHOP_ID}/products/variations`)
  - https://pos.pancake.vn/developers/api/en/shop.md (`GET /shops`, `GET /shops/{SHOP_ID}`)
- `pos-variations-2026-12-01.tsv`: the 101-row export of the read-only POS spike on 2026-12-01 (display_id, product name, retail price, fields, category, image count). It has no POS ids or image URLs.
- `variations-tsv-2026-12-01.json`: built from the TSV by `build-fixture-from-tsv.mjs` in the shape of the docs example. The ids (`fx-NNN`) and image URLs are synthetic. Every sensitive field holds `CANARY-SENSITIVE-NNN`, so the tests can show that the whitelist drops it.
- `snapshot-fixture.json`: the public snapshot built from that fixture by `serializeSnapshot`. It stands in for `src/data/catalog-snapshot.json` until a real snapshot is read with the API key.
