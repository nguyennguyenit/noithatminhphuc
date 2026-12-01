# POS test fixtures

Test data only. Never publish these files or copy them into `src/data/`.

- `openapi-variations-list-example.json`, `openapi-shops-list-example.json`, `openapi-shop-get-example.json`: response examples copied verbatim from the official Pancake POS Open API docs, read on 2026-12-01:
  - https://pos.pancake.vn/developers/api/en/product.md ("Product list", `GET /shops/{SHOP_ID}/products/variations`)
  - https://pos.pancake.vn/developers/api/en/shop.md (`GET /shops`, `GET /shops/{SHOP_ID}`)
- `pos-variations-2026-12-01.tsv`: the 101-row export of the read-only POS spike on 2026-12-01 (display_id, product name, retail price, fields, category, image count). It has no POS ids or image URLs.
- `variations-tsv-2026-12-01.json`: built from the TSV by `build-fixture-from-tsv.mjs` in the shape of the docs example. The ids (`fx-NNN`) and image URLs are synthetic. Every sensitive field holds `CANARY-SENSITIVE-NNN`, so the tests can show that the whitelist drops it.
- `snapshot-fixture.json`: the public snapshot built from that fixture by `serializeSnapshot`. It is the snapshot the library and CLI tests use; the site uses the real `src/data/catalog-snapshot.json`.
- `pos-public-variations-2026-12-01.json`: the real POS read of 2026-12-01 06:01 +07:00 (`GET /shops/407195186/products/variations`, 2 pages, read-only), whitelisted before it reached this repo: id, product id, display id, product name, retail price, fields, images, status flags; shop currency `VND`. No cost or wholesale price, stock, supplier or key. sha256 `54bc23d69698ec6aa25edfef01d9360e8a042f343b974a44369b7e9defee494a`. Hidden/locked/removed: 0/0/0. It contains supplier display ids and raw names, so it stays here (never in `src/` or `public/`).
- `replay-public-variations.mjs`: regenerates `src/data/catalog-snapshot.json` from that recording without POS and without a key: it serves the recording on the loopback mock POS and runs the real `scripts/catalog.mjs snapshot` with a fake key, then requires that the mock saw the fake key on every request. `tests/catalog-snapshot-real.test.mjs` checks the committed snapshot is byte-identical to the replay (sha256 `454428bdb56daee99fc8fda3a5344a5f9bd0f0bc6fcaf96499183cedc5cc8851`).
