// What a mark may hide from the visible-copy ledger, checked on the build: data-catalog (an
// element's body text) and each [catalog] of a template (data-copy-template on an element, a meta,
// a JSON-LD block, data-copy-template-<attribute>) may hold only a value of the catalog this build
// was made from (dist/catalog-public.json), [năm build] only the year; never a sentence. A template
// must also fit the text it stands for. Shared by tests/dist/copy-ledger.test.mjs and
// tests/dist/copy-ledger-covers-old-guard.test.mjs.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'node-html-parser';
import { BUILD_YEAR_PLACEHOLDER, CATALOG_PLACEHOLDER, templateCaptures, templateSlots } from '../helpers/copy-ledger.mjs';
import { groupCatalog } from '../../src/lib/catalog/group.ts';
import { parseSnapshot } from '../../src/lib/catalog/snapshot.ts';
import { PRICE_PLACEHOLDER } from '../../src/lib/utils.ts';
import { STATIC } from './dist-helpers.mjs';

/** Model titles and option labels of the catalog the build was made from. */
export function builtCatalog() {
  const { models } = groupCatalog(parseSnapshot(readFileSync(path.join(STATIC, 'catalog-public.json'), 'utf8')).variations);
  return { titles: new Set(models.map((m) => m.title)), optionLabels: new Set(models.flatMap((m) => m.options.map((o) => o.label))) };
}

/** True when `text` is a value a [catalog] mark may hold: a model title, a price, a count. */
export const isCatalogValue = ({ titles }, text) => titles.has(text) || text === PRICE_PLACEHOLDER || /^(Từ )?\d{1,3}(\.\d{3})* đ$/u.test(text) || /^\d{1,3}(\.\d{3})+$/u.test(text) || /^\d+$/u.test(text);

const squash = (text) => text.replace(/\s+/gu, ' ').trim();

/** The marks of one page: how many values they hide, and each one that hides something else. */
export function markProblems(html, catalog) {
  const root = parse(html);
  const bad = [];
  let marked = 0;
  for (const el of root.querySelectorAll('[data-catalog]')) {
    marked++;
    const text = squash(el.text);
    // An option label must be one of the catalog's option labels, not any text in that cell.
    const ok = el.hasAttribute('data-option-label') ? catalog.optionLabels.has(text) : isCatalogValue(catalog, text);
    if (!ok) bad.push(`<${el.rawTagName.toLowerCase()} data-catalog>: ${text}`);
  }
  for (const { where, template, text } of templateSlots(html)) {
    const captures = templateCaptures(template, text);
    if (captures === null) {
      bad.push(`${where}: "${squash(text)}" does not fit its template "${template}"`);
      continue;
    }
    for (const { placeholder, value } of captures) {
      marked++;
      const ok = placeholder === CATALOG_PLACEHOLDER ? isCatalogValue(catalog, value) : placeholder === BUILD_YEAR_PLACEHOLDER && /^\d{4}$/u.test(value);
      if (!ok) bad.push(`${where} ${placeholder}: ${value}`);
    }
  }
  return { marked, bad };
}
