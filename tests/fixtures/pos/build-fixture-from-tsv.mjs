// Rebuilds variations-tsv-2026-12-01.json from the read-only POS spike export
// (pos-variations-2026-12-01.tsv, 101 rows, 01/12/2026) in the response shape of the official
// docs example (openapi-variations-list-example.json): name and categories live under `product`.
// Ids and image URLs are synthetic; every sensitive field carries a CANARY-SENSITIVE value so
// tests can prove the whitelist projection drops them. This is a test fixture, never a catalog.
// Run: node tests/fixtures/pos/build-fixture-from-tsv.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const lines = fs.readFileSync(path.join(dir, 'pos-variations-2026-12-01.tsv'), 'utf8').trimEnd().split('\n');
const header = lines[0].split('\t');

const rows = lines.slice(1).map((line, index) => {
  const cells = Object.fromEntries(line.split('\t').map((value, i) => [header[i], value]));
  const n = String(index + 1).padStart(3, '0');
  const canary = `CANARY-SENSITIVE-${n}`;
  const field = cells.fields.trim().match(/^(\S+)\s+(.+)$/);
  return {
    id: `fx-${n}`,
    display_id: cells.display_id,
    product_id: `fx-p-${n}`,
    product: {
      name: cells.product_name,
      display_id: cells.display_id,
      categories: cells.categories ? [{ id: 1, name: cells.categories }] : [],
      is_published: true,
      supplier_product_ids: [canary],
      note: canary,
    },
    retail_price: Number(cells.retail_price),
    fields: field ? [{ id: `fx-f-${n}`, name: field[1], value: field[2] }] : [],
    images: Array.from({ length: Number(cells.n_images) }, (_, k) => `https://content.pancake.vn/fixture/${n}-${k + 1}.jpg`),
    is_hidden: false,
    is_locked: false,
    average_imported_price: canary,
    last_imported_price: canary,
    total_purchase_price: canary,
    wholesale_price: [{ price: canary }],
    price_table: [{ name: 'Giá bán sỉ', price: canary }],
    remain_quantity: canary,
    supplier: canary,
    variations_warehouses: [{ remain_quantity: canary, warehouse_id: canary }],
  };
});

fs.writeFileSync(path.join(dir, 'variations-tsv-2026-12-01.json'), `${JSON.stringify(rows, null, 2)}\n`);
console.log(`wrote ${rows.length} fixture variations`);
