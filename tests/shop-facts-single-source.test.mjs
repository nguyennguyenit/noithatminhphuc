// Single source of truth for the shop's facts: the warranty and the opening hours are written only in
// src/data/shop-policy.json and shown only through claimText()/<Claim>. A second place that spells
// one of them (src/config/site.ts had storeFacts.warranty = '1 năm' and contact hours
// '8:00 – 20:00' next to the JSON's "8h–20h") is how the two drifted apart; this scan fails on one.
// confirmedFact() remains only for the unconfirmed store locations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { POLICY_WORDING_SOURCE_PATHS } from './helpers/policy-phrases.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const existsInSrc = (rel) => existsSync(path.join(SRC, rel));

const files = readdirSync(SRC, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => path.relative(SRC, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
  .filter((rel) => !POLICY_WORDING_SOURCE_PATHS.has(rel) && /\.(astro|ts|mts|js|mjs|json|md|mdx)$/.test(rel));

/** Every match of `re` in src (the source of truth excluded), as "file:line: text". */
function hits(re) {
  const out = [];
  for (const rel of files) {
    readFileSync(path.join(SRC, rel), 'utf8').split('\n').forEach((line, i) => {
      if (re.test(line)) out.push(`src/${rel}:${i + 1}: ${line.trim()}`);
      re.lastIndex = 0;
    });
  }
  return out;
}

test('positive control: the scan reads the components and the site config', () => {
  for (const rel of ['config/site.ts', 'components/layout/Header.astro', 'components/layout/Footer.astro', 'lib/seo/json-ld.ts']) assert.ok(files.includes(rel), rel);
  assert.ok(existsInSrc('data/shop-policy.json'), 'data/shop-policy.json');
});

test('no second store of facts: storeFacts, confirmedHours, openingHoursForSchema are gone from src', () => {
  assert.deepEqual(hits(/\b(storeFacts|confirmedHours|openingHoursForSchema)\b/u), []);
});

test('warehouseHours / consultationHours appear only as claim ids (quoted strings)', () => {
  assert.deepEqual(hits(/(?<!['"])\b(warehouseHours|consultationHours)\b(?!['"])/u), []);
});

test('no hour range written outside the data (8:00 – 20:00, 8h-20h, ...)', () => {
  assert.deepEqual(hits(/\d{1,2}(:\d{2}|h)\s*[–-]\s*\d{1,2}(:\d{2}|h)/iu), []);
});

test('no warranty period written outside the data ("bảo hành 1 năm", ...)', () => {
  assert.deepEqual(hits(/bảo hành\s*\d/iu), []);
});

test('confirmedFact() is called only with the unconfirmed locations', () => {
  const calls = hits(/\bconfirmedFact\(/u);
  assert.ok(calls.length >= 1, 'positive control: the locations calls are found');
  assert.deepEqual(calls.filter((c) => !/\bconfirmedFact\(locations\)/u.test(c)), []);
});
