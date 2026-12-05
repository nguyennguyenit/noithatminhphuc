// ItemList JSON-LD on the catalog listings: the /san-pham/ hub, every category page with at
// least one model, and the ghế xếp landing when it lists models, list exactly the product
// cards the page renders, in their order. An empty category or an empty ghế xếp landing
// (built noindex,follow) and every other page carry none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES } from '../../src/lib/catalog/taxonomy.ts';
import { SITE, assertFreshBuild, existsInOutput, htmlPages, jsonLdBlocks, jsonLdNodes, page } from './dist-helpers.mjs';

assertFreshBuild();

// Same forbidden types and fields as tests/dist/dist-seo.test.mjs.
const FORBIDDEN_LD = /AggregateOffer|"availability"|"brand"|aggregateRating|"review"|"sku"|"mpn"|"gtin|FurnitureStore|LocalBusiness|PostalAddress|openingHours/;
const SUPPLIER = /\b(BQ|BTD|HL|PAK)\b/;
const HUB = 'san-pham/index.html';
const FOLDING = 'san-pham/ghe-xep/index.html';
const categoryFile = (cat) => `san-pham/${cat}/index.html`;
const robotsOf = (root) => root.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null;
const itemLists = (root) => jsonLdBlocks(root).flatMap(jsonLdNodes).filter((n) => n['@type'] === 'ItemList');
const productFiles = () => htmlPages().filter((f) => /^san-pham\/[^/]+\/[^/]+\/index\.html$/.test(f));
const cards = (root) => root.querySelectorAll('[data-product-item]').map((item) => ({
  href: item.querySelector('[data-product-card] a').getAttribute('href'),
  name: item.querySelector('[data-product-card] h3').text.trim(),
}));
const indexableCategories = () => Object.keys(CATEGORIES).filter((cat) => robotsOf(page(categoryFile(cat))) === null);
const foldingListing = () => htmlPages().includes(FOLDING) && robotsOf(page(FOLDING)) === null ? [FOLDING] : [];
const listingFiles = () => [HUB, ...indexableCategories().map(categoryFile), ...foldingListing()];

test('one ItemList on the hub and on each indexable category page; none on empty (noindex) categories or any other page', () => {
  const listings = listingFiles();
  assert.ok(listings.length >= 2, `positive control: listings ${listings}`);
  const empty = Object.keys(CATEGORIES).filter((cat) => !indexableCategories().includes(cat));
  for (const cat of empty) {
    const root = page(categoryFile(cat));
    assert.equal(robotsOf(root), 'noindex,follow', `${cat}: only an empty category is noindex`);
    assert.equal(root.querySelectorAll('[data-product-item]').length, 0, `${cat}: noindex category renders no product`);
  }
  for (const f of htmlPages()) assert.equal(itemLists(page(f)).length, listings.includes(f) ? 1 : 0, f);
});

test('numberOfItems and the list length equal the product cards rendered on the page', () => {
  for (const f of listingFiles()) {
    const root = page(f);
    const [list] = itemLists(root);
    const shown = root.querySelectorAll('[data-product-item]').length;
    assert.ok(shown > 0, `${f}: renders products`);
    assert.equal(list.numberOfItems, shown, `${f}: numberOfItems`);
    assert.equal(list.itemListElement.length, shown, `${f}: items`);
    assert.equal(root.querySelector('[data-product-count]').text.trim(), String(shown), `${f}: visible count`);
  }
});

test('each ListItem: position 1..n, a www canonical product URL built by the site, the card name in card order, no supplier code', () => {
  for (const f of listingFiles()) {
    const root = page(f);
    const [list] = itemLists(root);
    const shown = cards(root);
    list.itemListElement.forEach((item, i) => {
      assert.deepEqual(Object.keys(item).sort(), ['@type', 'name', 'position', 'url'], `${f} #${i + 1}`);
      assert.equal(item['@type'], 'ListItem');
      assert.equal(item.position, i + 1, `${f}: position`);
      assert.match(item.url, /^https:\/\/www\.noithatminhphuc\.com\/san-pham\/[a-z0-9-]+\/[a-z0-9-]+\/$/, `${f}: ${item.url}`);
      const u = new URL(item.url);
      assert.equal(u.origin, SITE);
      assert.ok(existsInOutput(u.pathname), `${f}: ${item.url} is not built`);
      assert.equal(u.pathname, shown[i].href, `${f}: ListItem ${i + 1} is the card at that place`);
      assert.equal(item.name, shown[i].name, `${f}: name of ListItem ${i + 1}`);
      assert.ok(item.name.length > 0);
      assert.doesNotMatch(item.name, SUPPLIER, `${f}: ${item.name}`);
    });
  }
});

test('ItemList holds only @context, @type, numberOfItems, itemListElement; no forbidden type or field', () => {
  for (const f of listingFiles()) {
    const block = jsonLdBlocks(page(f)).find((b) => b['@type'] === 'ItemList');
    assert.deepEqual(Object.keys(block).sort(), ['@context', '@type', 'itemListElement', 'numberOfItems'], f);
    assert.equal(block['@context'], 'https://schema.org', f);
    assert.doesNotMatch(JSON.stringify(block), FORBIDDEN_LD, f);
    assert.doesNotMatch(JSON.stringify(block), SUPPLIER, f);
  }
});

test('the hub ItemList names every built product page once; each category lists only its own models', () => {
  const [hub] = itemLists(page(HUB));
  const urls = hub.itemListElement.map((i) => new URL(i.url).pathname);
  assert.equal(new Set(urls).size, urls.length, 'no duplicate');
  assert.deepEqual([...urls].sort(), productFiles().map((f) => `/${f.replace(/index\.html$/, '')}`).sort());
  for (const cat of indexableCategories()) {
    const [list] = itemLists(page(categoryFile(cat)));
    for (const i of list.itemListElement) assert.ok(new URL(i.url).pathname.startsWith(`/san-pham/${cat}/`), `${cat}: ${i.url}`);
  }
});
