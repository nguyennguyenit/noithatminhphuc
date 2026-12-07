// Catalog lifecycle: a model that leaves the catalog never vanishes silently.
// - POS drops a model, or renames its product: the guard fails and names it (model-missing,
//   unmapped), on the real committed snapshot.
// - A model removed from model-map.ts (or whose slug changed) while the live site still lists it
//   (/build-info.json, the production baseline): the guard fails (model-removed) until the slug is
//   in retired-models.ts.
// - Every retired model's old URL does what its entry says, on Cloudflare (public/_redirects) and
//   on Vercel (vercel.json): a 301 to a live page, or no rule at all (404).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { baselineFromVariations, checkCatalog } from '../src/lib/catalog/guard.ts';
import { MODEL_MAP } from '../src/lib/catalog/model-map.ts';
import { productPath } from '../src/lib/catalog/public-urls.ts';
import { RETIRED_MODELS } from '../src/lib/catalog/retired-models.ts';
import { parseSnapshot } from '../src/lib/catalog/snapshot.ts';
import { CATEGORY_ORDER } from '../src/lib/catalog/taxonomy.ts';
import { locationFor, parseRedirects, redirectFor } from './helpers/cloudflare-rules.mjs';
import { vercelLocation, vercelRedirects } from './helpers/vercel-rules.mjs';

const SNAPSHOT = parseSnapshot(readFileSync(new URL('../src/data/catalog-snapshot.json', import.meta.url), 'utf8')).variations;
const BAR = 'ghe-bar-90cm';
const BAR_NAME = 'ghế bar 90cm';
const withoutBar = SNAPSHOT.filter((v) => v.name !== BAR_NAME);
const mapWithoutBar = MODEL_MAP.filter((m) => m.slug !== BAR);
/** A production baseline: the snapshot's models merged with the live /build-info.json, which still lists the bar stool. */
const liveBaseline = { ...baselineFromVariations(SNAPSHOT), priceFrom: { ...baselineFromVariations(SNAPSHOT).priceFrom, [BAR]: 240000 } };

const guard = (variations, { baseline = null, models = MODEL_MAP, retired = [] } = {}) =>
  checkCatalog({ variations, grouped: groupCatalog(variations, models), baseline, models, retired });
const lines = ({ issues }) => issues.map((i) => `${i.code}: ${i.detail}`);

test('premise: the snapshot has one bar stool variation and the guard passes on it', () => {
  assert.equal(SNAPSHOT.filter((v) => v.name === BAR_NAME).length, 1);
  assert.deepEqual(lines(guard(SNAPSHOT, { baseline: liveBaseline })), []);
});

test('POS drops a model: the build fails naming it, with or without a baseline', () => {
  for (const baseline of [null, liveBaseline]) {
    const result = guard(withoutBar, { baseline });
    assert.equal(result.ok, false);
    assert.deepEqual(lines(result), [`model-missing: ${BAR} has no priced variation on sale; fix POS, or move it from model-map.ts to retired-models.ts (a redirect target or null for 404)`]);
  }
});

test('POS renames a product: the new name fails as unmapped and the model as missing', () => {
  const renamed = SNAPSHOT.map((v) => (v.name === BAR_NAME ? { ...v, name: 'ghế bar 95cm' } : v));
  const result = lines(guard(renamed));
  assert.equal(result.length, 2);
  assert.match(result[0], /^unmapped: "ghế bar 95cm" \(.+\) matches no model; add an alias in model-map\.ts$/);
  assert.equal(result[1], `model-missing: ${BAR} has no priced variation on sale; fix POS, or move it from model-map.ts to retired-models.ts (a redirect target or null for 404)`);
});

test('a model removed from the map while the live site lists it fails until it is retired', () => {
  const removed = guard(withoutBar, { baseline: liveBaseline, models: mapWithoutBar });
  assert.deepEqual(lines(removed), [`model-removed: ${BAR} is published but no longer in model-map.ts; add it to retired-models.ts (a redirect target or null for 404)`]);
  for (const redirectTo of ['/san-pham/ghe-cafe/', null]) {
    assert.deepEqual(lines(guard(withoutBar, { baseline: liveBaseline, models: mapWithoutBar, retired: [{ slug: BAR, category: 'ghe-cafe', redirectTo }] })), []);
  }
});

test('a slug changed in the map: the old slug fails until it is retired with a redirect to the new page', () => {
  const models = MODEL_MAP.map((m) => (m.slug === BAR ? { ...m, slug: 'ghe-bar-cao-90cm' } : m));
  assert.deepEqual(lines(guard(SNAPSHOT, { baseline: liveBaseline, models })), [`model-removed: ${BAR} is published but no longer in model-map.ts; add it to retired-models.ts (a redirect target or null for 404)`]);
  const retired = [{ slug: BAR, category: 'ghe-cafe', redirectTo: '/san-pham/ghe-cafe/ghe-bar-cao-90cm/' }];
  assert.deepEqual(lines(guard(SNAPSHOT, { baseline: liveBaseline, models, retired })), []);
  assert.deepEqual(retiredModelProblems(retired, { models, cloudflare: parseRedirects(''), vercel: [] }), [
    `${BAR}: /san-pham/ghe-cafe/ghe-bar-90cm/ is not a 301 to /san-pham/ghe-cafe/ghe-bar-cao-90cm/ in public/_redirects`,
    `${BAR}: /san-pham/ghe-cafe/ghe-bar-90cm/ does not go to /san-pham/ghe-cafe/ghe-bar-cao-90cm/ in vercel.json`,
    `${BAR}: /san-pham/ghe-cafe/ghe-bar-90cm is not a 301 to /san-pham/ghe-cafe/ghe-bar-cao-90cm/ in public/_redirects`,
    `${BAR}: /san-pham/ghe-cafe/ghe-bar-90cm does not go to /san-pham/ghe-cafe/ghe-bar-cao-90cm/ in vercel.json`,
  ]);
});

/** What is wrong with the retired models against the map and the two redirect configurations. */
function retiredModelProblems(retired, { models, cloudflare, vercel }) {
  const problems = [];
  const live = new Set(['/san-pham/', ...CATEGORY_ORDER.map((c) => `/san-pham/${c}/`), ...models.map(productPath)]);
  const mapped = new Set(models.map((m) => m.slug));
  const seen = new Set();
  for (const r of retired) {
    if (seen.has(r.slug)) problems.push(`${r.slug}: retired twice`);
    seen.add(r.slug);
    if (mapped.has(r.slug)) problems.push(`${r.slug}: still in model-map.ts`);
    if (r.redirectTo !== null && !live.has(r.redirectTo)) problems.push(`${r.slug}: ${r.redirectTo} is not a catalog page`);
    const old = productPath(r);
    for (const path of [old, old.slice(0, -1)]) {
      if (r.redirectTo === null) {
        // Only the trailing-slash 301 of every catalog page may apply: the old page then answers 404.
        if (path === old && locationFor(path, cloudflare) !== null) problems.push(`${r.slug}: ${path} is redirected in public/_redirects, expected a 404`);
        if (path === old && vercelLocation(path, vercel) !== null) problems.push(`${r.slug}: ${path} is redirected in vercel.json, expected a 404`);
        continue;
      }
      if (locationFor(path, cloudflare) !== r.redirectTo || redirectFor(path, cloudflare)?.status !== 301) problems.push(`${r.slug}: ${path} is not a 301 to ${r.redirectTo} in public/_redirects`);
      if (vercelLocation(path, vercel) !== r.redirectTo) problems.push(`${r.slug}: ${path} does not go to ${r.redirectTo} in vercel.json`);
    }
  }
  return problems;
}

test('every retired model is out of the map and its old URL does what its entry says, on Cloudflare and Vercel', () => {
  assert.deepEqual(retiredModelProblems(RETIRED_MODELS, { models: MODEL_MAP, cloudflare: parseRedirects(), vercel: vercelRedirects() }), []);
});

test('the retired-model check: redirect lines, their order on Vercel, a live target, a 404 left alone', () => {
  const models = MODEL_MAP;
  const gone = { slug: 'ghe-cu', category: 'ghe-cafe', redirectTo: '/san-pham/ghe-cafe/' };
  const dynamic = '/san-pham/:category/:slug /san-pham/:category/:slug/ 301';
  const vercelDynamic = { source: '/san-pham/:category/:slug', destination: '/san-pham/:category/:slug/', statusCode: 301 };
  const cloudflare = parseRedirects(`/san-pham/ghe-cafe/ghe-cu /san-pham/ghe-cafe/ 301\n/san-pham/ghe-cafe/ghe-cu/ /san-pham/ghe-cafe/ 301\n${dynamic}\n`);
  const own = [
    { source: '/san-pham/ghe-cafe/ghe-cu', destination: '/san-pham/ghe-cafe/', statusCode: 301 },
    { source: '/san-pham/ghe-cafe/ghe-cu/', destination: '/san-pham/ghe-cafe/', statusCode: 301 },
  ];
  assert.deepEqual(retiredModelProblems([gone], { models, cloudflare, vercel: [...own, vercelDynamic] }), []);
  // Vercel takes the first matching entry: after the dynamic rule the slash-less URL goes to the old page.
  assert.deepEqual(retiredModelProblems([gone], { models, cloudflare, vercel: [vercelDynamic, ...own] }), ['ghe-cu: /san-pham/ghe-cafe/ghe-cu does not go to /san-pham/ghe-cafe/ in vercel.json']);
  // A 302 is not a permanent move.
  const temporary = parseRedirects(`/san-pham/ghe-cafe/ghe-cu /san-pham/ghe-cafe/ 302\n/san-pham/ghe-cafe/ghe-cu/ /san-pham/ghe-cafe/ 301\n`);
  assert.deepEqual(retiredModelProblems([gone], { models, cloudflare: temporary, vercel: own }), ['ghe-cu: /san-pham/ghe-cafe/ghe-cu is not a 301 to /san-pham/ghe-cafe/ in public/_redirects']);
  // The target must be a page of the catalog; the slug must have left the map; one entry per slug.
  assert.ok(retiredModelProblems([{ ...gone, redirectTo: '/san-pham/ghe-cafe/ghe-khong-co/' }], { models, cloudflare, vercel: own }).includes('ghe-cu: /san-pham/ghe-cafe/ghe-khong-co/ is not a catalog page'));
  assert.ok(retiredModelProblems([{ ...gone, slug: BAR }], { models, cloudflare, vercel: own }).includes(`${BAR}: still in model-map.ts`));
  assert.ok(retiredModelProblems([gone, gone], { models, cloudflare, vercel: own }).includes('ghe-cu: retired twice'));
  // A 404: no rule may send the old page anywhere; the slash-less URL still gets the trailing slash.
  const notFound = { ...gone, redirectTo: null };
  assert.deepEqual(retiredModelProblems([notFound], { models, cloudflare: parseRedirects(`${dynamic}\n`), vercel: [vercelDynamic] }), []);
  assert.deepEqual(retiredModelProblems([notFound], { models, cloudflare, vercel: own }), [
    'ghe-cu: /san-pham/ghe-cafe/ghe-cu/ is redirected in public/_redirects, expected a 404',
    'ghe-cu: /san-pham/ghe-cafe/ghe-cu/ is redirected in vercel.json, expected a 404',
  ]);
});
