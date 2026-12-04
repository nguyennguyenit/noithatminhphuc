// Every line of copy the built pages show or say (body text, alt / aria-label / title attributes,
// title and meta, og:* and twitter:*, JSON-LD) is listed in tests/copy-ledger.txt, and nothing else
// is; the pages are the static ones and the on-demand /lien-he, rendered by the built Worker. This
// replaced the fabricated-claim deny-list (FABRICATED_PATTERNS): a list of bad phrases let new
// wording through ("Có show room."), the ledger instead makes every copy change a diff in the PR.
// Changing copy on purpose: `pnpm build && pnpm copy:accept`, then commit tests/copy-ledger.txt; the
// reviewer reads its diff. Catalog values (names, prices, counts) are marked where they sit
// (data-catalog, data-copy-template: src/lib/copy-text.ts) and stay out, so a catalog refresh does
// not touch the ledger; the last test checks a mark never holds anything else.
// What a line is: tests/helpers/copy-ledger.mjs. Run: pnpm build && pnpm test:dist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'node-html-parser';
import { BUILD_YEAR_PLACEHOLDER, CATALOG_PLACEHOLDER, LEDGER_FILE, diffLedger, formatLedger, mergeCopyLines, parseLedger, templateCaptures, templateSlots } from '../helpers/copy-ledger.mjs';
import { groupCatalog } from '../../src/lib/catalog/group.ts';
import { MODEL_MAP } from '../../src/lib/catalog/model-map.ts';
import { parseSnapshot } from '../../src/lib/catalog/snapshot.ts';
import { CATEGORIES, HUB_NAME } from '../../src/lib/catalog/taxonomy.ts';
import { PRICE_PLACEHOLDER } from '../../src/lib/utils.ts';
import { REPO, STATIC, assertFreshBuild, builtCopyByRoute, builtPages } from './dist-helpers.mjs';

assertFreshBuild();

const ledgerPath = path.join(REPO, LEDGER_FILE);
const committedText = existsSync(ledgerPath) ? readFileSync(ledgerPath, 'utf8') : '';

const MONEY = /\d{1,3}(?:\.\d{3})+ đ/u;
// The prefix of a line that is not body text (tests/helpers/copy-ledger.mjs), and its value.
const PREFIXED = /^(?:title|meta title|meta description|alt|aria-label|title-attr|(?:og|twitter):[\w:]+|jsonld: \S+): (.*)$/u;

async function ledger() {
  const byRoute = await builtCopyByRoute();
  const built = mergeCopyLines(byRoute.values());
  const routesOf = (line) => {
    const routes = [...byRoute].filter(([, lines]) => lines.includes(line)).map(([route]) => route);
    return routes.length > 3 ? `${routes.slice(0, 3).join(', ')} … +${routes.length - 3}` : routes.join(', ');
  };
  return { byRoute, built, routesOf };
}

test(`the copy of every built page equals ${LEDGER_FILE}, line for line`, async () => {
  const { built, routesOf } = await ledger();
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

// /lien-he renders on demand (prerender = false): no HTML of it in the build output, so the
// Worker renders it for the ledger (tests/helpers/render-on-demand.mjs). Checked by structure,
// not by wording, so a copy change on the page needs only `pnpm copy:accept`.
test('the on-demand /lien-he is read through the built Worker, like a static page', async () => {
  const { byRoute } = await ledger();
  const html = (await builtPages()).get('/lien-he') ?? '';
  const lines = byRoute.get('/lien-he') ?? [];
  assert.ok(!existsSync(path.join(STATIC, 'lien-he', 'index.html')) && !existsSync(path.join(STATIC, 'lien-he.html')), 'positive control: /lien-he has no static HTML');
  const root = parse(html);
  const h1 = root.querySelector('main h1')?.text.replace(/\s+/gu, ' ').trim();
  assert.ok(h1 && lines.includes(h1), `/lien-he: its <h1> (${h1}) is not a line of its copy`);
  assert.ok(lines.some((l) => l.startsWith('title: ')) && lines.some((l) => l.startsWith('meta description: ')), '/lien-he: its title and meta description are not read');
  const elsewhere = new Set([...byRoute].filter(([route]) => route !== '/lien-he').flatMap(([, ls]) => ls));
  const own = lines.filter((l) => !elsewhere.has(l));
  assert.ok(own.length >= 5, `/lien-he adds only ${own.length} line(s) no static page has: ${JSON.stringify(own)}`);
});

// Every model title (src/lib/catalog/model-map.ts) and every price must be marked, so neither
// reaches the ledger, in any of its parts.
test('catalog names and prices never reach the ledger: every one is marked', async () => {
  const { built, routesOf } = await ledger();
  const pages = await builtPages();
  const titles = MODEL_MAP.map((m) => m.title);
  const productPages = [...pages].filter(([route]) => /^\/san-pham\/[^/]+\/[^/]+\/$/.test(route));
  assert.equal(productPages.length, MODEL_MAP.length, 'positive control: one built page per pinned model');
  const shownNames = productPages.map(([, html]) => parse(html).querySelector('h1')?.text.trim());
  assert.deepEqual(shownNames.filter((n) => !titles.includes(n)), [], 'positive control: each product h1 is a model title');
  // A model title can also be a taxonomy name, written in src/lib/catalog/taxonomy.ts (category
  // "Xe quầy cafe", quick filter "Bàn trà chanh"): that text is editorial and stays in the ledger.
  const taxonomy = new Set([HUB_NAME, ...Object.values(CATEGORIES).flatMap((c) => [c.name, ...c.subgroups.map((s) => s.name)])]);
  const leaks = built.filter((l) => {
    const value = PREFIXED.exec(l)?.[1] ?? l;
    return MONEY.test(l) || (titles.includes(value) && !taxonomy.has(value));
  });
  assert.deepEqual(leaks.map((l) => `${l}    (${routesOf(l)})`), []);
});

// A mark hides its text from the ledger: data-catalog (an element's body text) and each [catalog]
// of a template (data-copy-template on an element, a meta, a JSON-LD block, or -alt, -aria-label,
// -title) may hold only a value of the catalog this build was made from (dist/catalog-public.json),
// [năm build] only the year; never a sentence. A template must also fit the text it stands for.
test('marked copy holds only catalog values: a model title, an option label, a price, a count, the year', async () => {
  const { models } = groupCatalog(parseSnapshot(readFileSync(path.join(STATIC, 'catalog-public.json'), 'utf8')).variations);
  const titles = new Set(models.map((m) => m.title));
  const optionLabels = new Set(models.flatMap((m) => m.options.map((o) => o.label)));
  assert.ok(titles.size >= MODEL_MAP.length && optionLabels.size > 0, 'positive control: the built catalog has models and options');
  const isValue = (text) => titles.has(text) || text === PRICE_PLACEHOLDER || /^(Từ )?\d{1,3}(\.\d{3})* đ$/u.test(text) || /^\d+$/u.test(text);
  const squash = (text) => text.replace(/\s+/gu, ' ').trim();
  const bad = [];
  let marked = 0;
  for (const [route, html] of await builtPages()) {
    const root = parse(html);
    for (const el of root.querySelectorAll('[data-catalog]')) {
      marked++;
      const text = squash(el.text);
      // An option label must be one of the catalog's option labels, not any text in that cell.
      const ok = el.hasAttribute('data-option-label') ? optionLabels.has(text) : isValue(text);
      if (!ok) bad.push(`${route} <${el.rawTagName.toLowerCase()} data-catalog>: ${text}`);
    }
    for (const { where, template, text } of templateSlots(html)) {
      const captures = templateCaptures(template, text);
      if (captures === null) {
        bad.push(`${route} ${where}: "${squash(text)}" does not fit its template "${template}"`);
        continue;
      }
      for (const { placeholder, value } of captures) {
        marked++;
        const ok = placeholder === CATALOG_PLACEHOLDER ? isValue(value) : placeholder === BUILD_YEAR_PLACEHOLDER && /^\d{4}$/u.test(value);
        if (!ok) bad.push(`${route} ${where} ${placeholder}: ${value}`);
      }
    }
  }
  assert.ok(marked >= MODEL_MAP.length * 4, `positive control: ${marked} marked values`);
  assert.deepEqual(bad, []);
});
