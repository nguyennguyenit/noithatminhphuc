// Every line of text the built pages show is listed in tests/copy-ledger.txt, and nothing else is.
// This replaced the fabricated-claim deny-list (FABRICATED_PATTERNS): a list of bad phrases let new
// wording through ("Có show room."), the ledger instead makes every copy change a diff in the PR.
// Changing copy on purpose: `pnpm build && pnpm copy:accept`, then commit tests/copy-ledger.txt; the
// reviewer reads its diff. Catalog text (names, prices, counts) is marked data-catalog in the
// components and stays out, so a catalog refresh does not touch the ledger.
// What a line is: tests/helpers/copy-ledger.mjs. Run: pnpm build && pnpm test:dist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { LEDGER_FILE, diffLedger, formatLedger, mergeCopyLines, parseLedger } from '../helpers/copy-ledger.mjs';
import { MODEL_MAP } from '../../src/lib/catalog/model-map.ts';
import { CATEGORIES, HUB_NAME } from '../../src/lib/catalog/taxonomy.ts';
import { PRICE_PLACEHOLDER } from '../../src/lib/utils.ts';
import { REPO, assertFreshBuild, builtCopyByRoute, htmlPages, page, pathOfFile } from './dist-helpers.mjs';

assertFreshBuild();

const byRoute = builtCopyByRoute();
const built = mergeCopyLines(byRoute.values());
const ledgerPath = path.join(REPO, LEDGER_FILE);
const committedText = existsSync(ledgerPath) ? readFileSync(ledgerPath, 'utf8') : '';

const MONEY = /\d{1,3}(?:\.\d{3})+ đ/u;

function routesOf(line) {
  const routes = [...byRoute].filter(([, lines]) => lines.includes(line)).map(([route]) => route);
  return routes.length > 3 ? `${routes.slice(0, 3).join(', ')} … +${routes.length - 3}` : routes.join(', ');
}

test(`the copy of every built page equals ${LEDGER_FILE}, line for line`, () => {
  const committed = parseLedger(committedText);
  const { added, removed } = diffLedger(committed, built);
  if (added.length || removed.length) {
    assert.fail([
      `visible copy differs from ${LEDGER_FILE}: ${added.length} line(s) added, ${removed.length} removed`,
      ...added.map((l) => `+ ${l}    (${routesOf(l)})`),
      ...removed.map((l) => `- ${l}`),
      `If every change is intended, run \`pnpm copy:accept\` (after \`pnpm build\`) and commit ${LEDGER_FILE}: its diff is what the reviewer approves.`,
    ].join('\n'));
  }
  assert.equal(committedText, formatLedger(built), `${LEDGER_FILE} is not in the form \`pnpm copy:accept\` writes (sorted, unique, LF): rewrite it with the script, not by hand`);
});

// Every model title (src/lib/catalog/model-map.ts) and every price must sit inside a data-catalog
// element, so neither reaches the ledger.
test('catalog names and prices never reach the ledger: every one is marked data-catalog', () => {
  const titles = MODEL_MAP.map((m) => m.title);
  const productPages = htmlPages().filter((f) => /^san-pham\/[^/]+\/[^/]+\/index\.html$/.test(f));
  assert.equal(productPages.length, MODEL_MAP.length, 'positive control: one built page per pinned model');
  const shownNames = productPages.map((f) => page(f).querySelector('h1')?.text.trim());
  assert.deepEqual(shownNames.filter((n) => !titles.includes(n)), [], 'positive control: each product h1 is a model title');
  // A model title can also be a taxonomy name, written in src/lib/catalog/taxonomy.ts (category
  // "Xe quầy cafe", quick filter "Bàn trà chanh"): that text is editorial and stays in the ledger.
  const taxonomy = new Set([HUB_NAME, ...Object.values(CATEGORIES).flatMap((c) => [c.name, ...c.subgroups.map((s) => s.name)])]);
  const leaks = built.filter((l) => MONEY.test(l) || (titles.includes(l) && !taxonomy.has(l)));
  assert.deepEqual(leaks.map((l) => `${l}    (${routesOf(l)})`), []);
});

// data-catalog (and data-catalog-value, data-build-year) hide text from the ledger, so they may hold
// only catalog values and the year, never a sentence.
test('data-catalog holds only catalog values: a model title, an option label, a price, a count', () => {
  const titles = new Set(MODEL_MAP.map((m) => m.title));
  const isValue = (text) => text === PRICE_PLACEHOLDER
    || /^(Từ )?\d{1,3}(\.\d{3})* đ$/u.test(text)
    || /^\d+$/u.test(text)
    || /^\d+ mẫu, (giá )?từ \d{1,3}(\.\d{3})* đ$/u.test(text);
  const squash = (text) => text.replace(/\s+/gu, ' ').trim();
  const bad = [];
  let marked = 0;
  for (const f of htmlPages()) {
    const root = page(f);
    for (const el of root.querySelectorAll('[data-catalog]')) {
      marked++;
      const tag = el.rawTagName.toLowerCase();
      const text = squash(tag === 'meta' ? el.getAttribute('content') : el.text);
      const ok = tag === 'title' ? [...titles].some((t) => text === `${t} | Nội Thất Minh Phúc`)
        : tag === 'meta' ? el.getAttribute('name') === 'description' && (MONEY.test(text) || /\d+ mẫu/u.test(text))
          : titles.has(text) || el.hasAttribute('data-option-label') || isValue(text);
      if (!ok) bad.push(`${pathOfFile(f)} <${tag} data-catalog>: ${text}`);
    }
    for (const [attr, valid] of [['data-catalog-value', isValue], ['data-build-year', (v) => /^\d{4}$/u.test(v)]]) {
      for (const el of root.querySelectorAll(`[${attr}]`)) {
        marked++;
        const value = squash(el.getAttribute(attr));
        if (!valid(value) || !squash(el.text).includes(value)) bad.push(`${pathOfFile(f)} <${el.rawTagName.toLowerCase()} ${attr}="${value}">: ${squash(el.text)}`);
      }
    }
  }
  assert.ok(marked >= MODEL_MAP.length * 4, `positive control: ${marked} marked elements`);
  assert.deepEqual(bad, []);
});
