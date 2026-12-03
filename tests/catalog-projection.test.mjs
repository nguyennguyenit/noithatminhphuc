// Whitelist projection: only public fields survive; name comes from product.name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectVariation, CATALOG_VARIATION_KEYS } from '../src/lib/catalog/projection.ts';

const docsExample = JSON.parse(readFileSync(new URL('./fixtures/pos/openapi-variations-list-example.json', import.meta.url), 'utf8'));
const fixture = JSON.parse(readFileSync(new URL('./fixtures/pos/variations-tsv-2026-12-01.json', import.meta.url), 'utf8'));
const WHITELIST = ['id', 'productId', 'name', 'retailPrice', 'fields', 'images', 'isHidden', 'isLocked', 'isRemoved', 'badFields'];

test('docs example: name from product.name, fields and images kept, absent is_removed means false', () => {
  const raw = docsExample.data[0];
  const v = projectVariation(raw, { currencyDivisor: 1 });
  assert.equal(v.id, raw.id);
  assert.equal(v.productId, raw.product_id);
  assert.equal(v.name, raw.product.name);
  assert.equal(v.retailPrice, raw.retail_price);
  assert.deepEqual(v.fields, raw.fields.map(({ name, value }) => ({ name, value })));
  assert.deepEqual(v.images, raw.images);
  assert.equal('is_removed' in raw, false);
  assert.equal(v.isRemoved, false);
  assert.equal(v.isHidden, false);
});

test('fixture with canaries: raw carries sensitive data, projection carries none and only whitelisted keys', () => {
  assert.deepEqual([...CATALOG_VARIATION_KEYS].sort(), [...WHITELIST].sort());
  for (const raw of fixture) {
    assert.ok(JSON.stringify(raw).includes('CANARY-SENSITIVE'), 'positive control: the raw row holds canaries');
    const v = projectVariation(raw, { currencyDivisor: 1 });
    assert.deepEqual(Object.keys(v).sort(), [...WHITELIST].sort());
    const out = JSON.stringify(v);
    assert.ok(!out.includes('CANARY-SENSITIVE'), `leak in ${raw.id}`);
    assert.ok(!/supplier|wholesale|imported|purchase|remain_quantity|warehouses/.test(out));
  }
});

test('VND100 prices are divided; missing or non-numeric retail_price becomes null; 0/1 flags are read', () => {
  const raw = fixture[0];
  assert.equal(projectVariation({ ...raw, retail_price: 18_500_000 }, { currencyDivisor: 100 }).retailPrice, 185_000);
  assert.equal(projectVariation({ ...raw, retail_price: undefined }, { currencyDivisor: 1 }).retailPrice, null);
  assert.equal(projectVariation({ ...raw, retail_price: '185000' }, { currencyDivisor: 1 }).retailPrice, null);
  const flagged = projectVariation({ ...raw, is_hidden: 1, is_locked: 0, is_removed: true }, { currencyDivisor: 1 });
  assert.deepEqual([flagged.isHidden, flagged.isLocked, flagged.isRemoved], [true, false, true]);
});

test('A8: status flags: true/1 off sale; false/0/null/absent on sale; any other value is reported as a bad field', () => {
  const raw = fixture[0];
  const read = (value) => projectVariation({ ...raw, is_hidden: value }, { currencyDivisor: 1 });
  for (const value of [true, 1]) assert.equal(read(value).isHidden, true, String(value));
  for (const value of [false, 0, null, undefined]) {
    assert.equal(read(value).isHidden, false, String(value));
    assert.deepEqual(read(value).badFields, []);
  }
  for (const value of ['1', 'true', 2, -1, {}]) assert.deepEqual(read(value).badFields, ['is_hidden'], JSON.stringify(value));
});
