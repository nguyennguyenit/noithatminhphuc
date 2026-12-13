// Whitespace-only `required` used to be copy-pasted: `setCustomValidity` in
// lien-he.astro and QuoteDialog.astro, already drifted (Input vs Input|Textarea).
// The helper lives in conversion-tracking-client.ts (loaded on every page).
// This file does not import that module, so it still loads on a tree that only has the copies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTextTree } from './helpers/policy-claim-needles.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const SOURCE = 'src/lib/analytics/conversion-tracking-client.ts';
const THIS_TEST = 'tests/whitespace-required-single-source.test.mjs';
const SET_CUSTOM = /\.setCustomValidity\s*\(/;

function scanned() {
  return readTextTree(REPO, 'src');
}

function copiesIn(files) {
  return files.filter((f) => f.path !== SOURCE && f.path !== THIS_TEST && SET_CUSTOM.test(f.text)).map((f) => f.path).sort();
}

test('setCustomValidity for whitespace-only required fields lives only in conversion-tracking-client.ts', () => {
  const copies = copiesIn(scanned());
  assert.deepEqual(
    copies,
    [],
    `copy-pasted setCustomValidity in ${copies.join(', ')}: delete it and call flagWhitespaceOnlyRequired from src/lib/analytics/conversion-tracking-client.ts`,
  );
  assert.ok(existsSync(path.join(REPO, SOURCE)), 'src/lib/analytics/conversion-tracking-client.ts is missing: put flagWhitespaceOnlyRequired there');
  assert.match(
    readFileSync(path.join(REPO, SOURCE), 'utf8'),
    /function flagWhitespaceOnlyRequired[\s\S]*\.setCustomValidity\s*\(/,
    `${SOURCE}: flagWhitespaceOnlyRequired must call setCustomValidity so native required rejects whitespace-only input`,
  );
});

test('a setCustomValidity pasted into a scanned file is reported (the check above is not vacuous)', () => {
  const files = scanned();
  const target = 'src/pages/lien-he.astro';
  const file = files.find((f) => f.path === target);
  assert.ok(file, `${target} is scanned`);
  const injected = files.map((f) => (f.path === target ? { ...f, text: `${f.text}\nel.setCustomValidity('x');\n` } : f));
  assert.ok(copiesIn(injected).includes(target), `the scanner must report a copy pasted into ${target}`);
});
