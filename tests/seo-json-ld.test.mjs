// Structured data builders: Product + Offer or AggregateOffer (the prices the page shows), BreadcrumbList, ItemList, Organization, BlogPosting,
// FurnitureStore areaServed, and the <script>-safe serializer. Acceptance: reports/fable-acceptance-dot2.md
// B13–B15 (plan Q6, Q11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workshops } from '../src/config/site.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { parseSnapshot } from '../src/lib/catalog/snapshot.ts';
import { jsonLd } from '../src/lib/seo/json-ld-escape.ts';
import { jsonLdTemplate } from '../src/lib/copy-text.ts';
import { blogPostingJsonLd, breadcrumbJsonLd, itemListJsonLd, organizationJsonLd, productJsonLd, workshopJsonLd } from '../src/lib/seo/json-ld.ts';

const SITE = 'https://www.noithatminhphuc.com';
const model = {
  slug: 'ghe-camping',
  title: 'Ghế Camping',
  category: 'ghe-cafe',
  subgroup: 'camping',
  priceFrom: 155000,
  options: [],
  images: ['https://content.pancake.vn/a.jpg', 'https://content.pancake.vn/b.jpg'],
  variationIds: ['x'],
};

test('Product with one price shown: exactly the allowed keys and one Offer priced as a number', () => {
  // What the page writes: catalog values are marked in the object (src/lib/copy-text.ts), JSON has the values.
  const p = JSON.parse(jsonLd(productJsonLd(model, { site: SITE, categoryName: 'Ghế cafe' })));
  assert.deepEqual(Object.keys(p).sort(), ['@context', '@type', 'description', 'image', 'name', 'offers', 'url']);
  assert.equal(p['@context'], 'https://schema.org');
  assert.equal(p['@type'], 'Product');
  assert.equal(p.name, 'Ghế Camping');
  assert.equal(p.url, `${SITE}/san-pham/ghe-cafe/ghe-camping/`);
  assert.deepEqual(p.image, model.images);
  assert.deepEqual(Object.keys(p.offers).sort(), ['@type', 'itemCondition', 'price', 'priceCurrency', 'url']);
  assert.equal(p.offers['@type'], 'Offer');
  assert.equal(p.offers.price, 155000);
  assert.equal(typeof p.offers.price, 'number');
  assert.equal(p.offers.priceCurrency, 'VND');
  assert.equal(p.offers.itemCondition, 'https://schema.org/NewCondition');
  assert.equal(p.offers.url, p.url);
  assert.match(p.description, /155\.000/);
  assert.doesNotMatch(JSON.stringify(p), /AggregateOffer|availability|brand|aggregateRating|review|sku|mpn|gtin/);
});

const option = (label, priceFrom) => ({ label, priceFrom, images: ['https://content.pancake.vn/a.jpg'] });
const offersOf = (m) => JSON.parse(jsonLd(productJsonLd(m, { site: SITE, categoryName: 'Ghế cafe' }))).offers;

test('options at different prices: one AggregateOffer from the "từ" price to the highest option price', () => {
  const ranged = { ...model, options: [option('Tiêu chuẩn', 155000), option('Màu sáng', 155000), option('Size L', 175000)] };
  const schema = productJsonLd(ranged, { site: SITE, categoryName: 'Ghế cafe' });
  assert.deepEqual(JSON.parse(jsonLd(schema)).offers, {
    '@type': 'AggregateOffer',
    lowPrice: 155000,
    highPrice: 175000,
    offerCount: 3,
    priceCurrency: 'VND',
    url: `${SITE}/san-pham/ghe-cafe/ghe-camping/`,
    itemCondition: 'https://schema.org/NewCondition',
  });
  // The three numbers are catalog values: the copy ledger reads [catalog] in their place.
  const t = JSON.parse(jsonLdTemplate(schema)).offers;
  assert.deepEqual([t.lowPrice, t.highPrice, t.offerCount, t['@type']], ['[catalog]', '[catalog]', '[catalog]', 'AggregateOffer']);
});

test('options that all cost the same: one Offer at that price, no range', () => {
  const offers = offersOf({ ...model, priceFrom: 140000, options: [option('Tiêu chuẩn', 140000), option('Màu trắng', 140000)] });
  assert.deepEqual(Object.keys(offers).sort(), ['@type', 'itemCondition', 'price', 'priceCurrency', 'url']);
  assert.equal(offers['@type'], 'Offer');
  assert.equal(offers.price, 140000);
});

test('every model of the committed catalog: the schema states the prices its page shows, lowest = "Từ X"', () => {
  const { variations } = parseSnapshot(readFileSync(new URL('../src/data/catalog-snapshot.json', import.meta.url), 'utf8'));
  const { models } = groupCatalog(variations);
  let ranges = 0;
  for (const m of models) {
    const offers = offersOf(m);
    const shown = m.options.length ? m.options.map((o) => o.priceFrom) : [m.priceFrom];
    if (offers['@type'] === 'Offer') {
      assert.equal(offers.price, m.priceFrom, m.slug);
      assert.deepEqual(new Set(shown), new Set([m.priceFrom]), `${m.slug}: one price shown`);
    } else {
      ranges += 1;
      assert.equal(offers['@type'], 'AggregateOffer', m.slug);
      assert.equal(offers.lowPrice, m.priceFrom, m.slug);
      assert.equal(offers.lowPrice, Math.min(...shown), m.slug);
      assert.equal(offers.highPrice, Math.max(...shown), m.slug);
      assert.ok(offers.highPrice > offers.lowPrice, m.slug);
      assert.equal(offers.offerCount, m.options.length, m.slug);
    }
  }
  // ghe-3-manh, ghe-camping, ban-cnc-canh-vuong, ban-gia-day list options at different prices.
  assert.equal(ranges, 4);
});

test('BreadcrumbList numbers its items 1..n with absolute URLs', () => {
  const b = breadcrumbJsonLd(SITE, [
    { name: 'Trang chủ', path: '/' },
    { name: 'Bàn ghế cafe', path: '/san-pham/' },
    { name: 'Ghế cafe', path: '/san-pham/ghe-cafe/' },
    { name: 'Ghế Camping', path: '/san-pham/ghe-cafe/ghe-camping/' },
  ]);
  assert.equal(b['@type'], 'BreadcrumbList');
  assert.deepEqual(b.itemListElement.map((i) => i.position), [1, 2, 3, 4]);
  assert.deepEqual(b.itemListElement.map((i) => i.item), [`${SITE}/`, `${SITE}/san-pham/`, `${SITE}/san-pham/ghe-cafe/`, `${SITE}/san-pham/ghe-cafe/ghe-camping/`]);
  assert.ok(b.itemListElement.every((i) => i['@type'] === 'ListItem'));
});

test('ItemList: the models in order, position 1..n, canonical product URLs, titles and count marked as catalog copy', () => {
  const models = [model, { ...model, slug: 'ban-la', title: 'Bàn lá', category: 'ban-cafe', subgroup: 'la' }];
  const schema = itemListJsonLd(SITE, models);
  const l = JSON.parse(jsonLd(schema));
  assert.deepEqual(l, {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    numberOfItems: 2,
    itemListElement: [
      { '@type': 'ListItem', position: 1, url: `${SITE}/san-pham/ghe-cafe/ghe-camping/`, name: 'Ghế Camping' },
      { '@type': 'ListItem', position: 2, url: `${SITE}/san-pham/ban-cafe/ban-la/`, name: 'Bàn lá' },
    ],
  });
  // The copy ledger reads the template: catalog values replaced, fixed words kept.
  const t = JSON.parse(jsonLdTemplate(schema));
  assert.equal(t.numberOfItems, '[catalog]');
  assert.deepEqual(t.itemListElement.map((i) => [i.position, i.name, i['@type']]), [['[catalog]', '[catalog]', 'ListItem'], ['[catalog]', '[catalog]', 'ListItem']]);
  assert.deepEqual(JSON.parse(jsonLd(itemListJsonLd(SITE, []))), { '@context': 'https://schema.org', '@type': 'ItemList', numberOfItems: 0, itemListElement: [] });
});

test('Organization carries only name, url, logo, telephone and areaServed Việt Nam (no address, no opening hours)', () => {
  const o = organizationJsonLd(SITE);
  assert.deepEqual(JSON.parse(jsonLd(o)), {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Nội Thất Minh Phúc',
    url: `${SITE}/`,
    logo: `${SITE}/images/logo.png`,
    telephone: '+84799169486',
    areaServed: { '@type': 'Country', name: 'Việt Nam' },
  });
  assert.doesNotMatch(JSON.stringify(o), /openingHours/);
});

test('BlogPosting: headline, canonical mainEntityOfPage, vi, Organization author/publisher; dates only when set', () => {
  const post = { title: 'Giá bàn ghế cafe', description: 'Bảng giá theo mẫu.', slug: 'gia-ban-ghe-cafe', publishedAt: null, updatedAt: null };
  const undated = blogPostingJsonLd(post, SITE);
  const url = `${SITE}/blog/gia-ban-ghe-cafe/`;
  assert.deepEqual(Object.keys(undated).sort(), ['@context', '@type', 'author', 'description', 'headline', 'inLanguage', 'mainEntityOfPage', 'publisher', 'url']);
  assert.equal(undated['@type'], 'BlogPosting');
  assert.equal(undated.headline, 'Giá bàn ghế cafe');
  assert.equal(undated.url, url);
  assert.deepEqual(undated.mainEntityOfPage, { '@type': 'WebPage', '@id': url });
  assert.equal(undated.inLanguage, 'vi');
  // Author and publisher carry the shop's Organization identity, without the JSON-LD context.
  const { '@context': _, ...org } = organizationJsonLd(SITE);
  assert.deepEqual(undated.author, org);
  assert.deepEqual(undated.publisher, org);

  const dated = blogPostingJsonLd({ ...post, publishedAt: new Date('2026-12-01'), updatedAt: new Date('2026-12-02'), image: '/images/logo.png' }, SITE);
  assert.equal(dated.datePublished, '2026-12-01T00:00:00.000Z');
  assert.equal(dated.dateModified, '2026-12-02T00:00:00.000Z');
  assert.equal(dated.image, `${SITE}/images/logo.png`);
  assert.doesNotMatch(JSON.stringify(dated), /LocalBusiness|openingHours|PostalAddress|"price|Offer/);
});

// Where the shop sells, written by hand: the shop delivers nationwide, so one schema.org Country.
const VIETNAM = { '@type': 'Country', name: 'Việt Nam' };
// The exact keys of the two node types that carry areaServed: nothing else (no geo, hours, postal code…).
const EXACT_KEYS = {
  Organization: ['@type', 'areaServed', 'logo', 'name', 'telephone', 'url'],
  FurnitureStore: ['@type', 'address', 'areaServed', 'hasMap', 'name', 'telephone', 'url'],
};
/** What is wrong with the areaServed of a serialized JSON-LD block: every Organization and FurnitureStore
 *  node carries exactly VIETNAM and only its allowed keys; no other node carries areaServed. */
function areaServedProblems(block) {
  const problems = [];
  const walk = (v, where) => {
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${where}[${i}]`));
    if (!v || typeof v !== 'object') return;
    const type = v['@type'];
    if (type in EXACT_KEYS) {
      if (JSON.stringify(v.areaServed) !== JSON.stringify(VIETNAM)) problems.push(`${where} ${type}: areaServed ${JSON.stringify(v.areaServed)}`);
      const keys = Object.keys(v).filter((k) => k !== '@context').sort();
      if (JSON.stringify(keys) !== JSON.stringify(EXACT_KEYS[type])) problems.push(`${where} ${type}: keys ${keys.join(',')}`);
    } else if ('areaServed' in v) problems.push(`${where} ${type}: unexpected areaServed`);
    for (const [k, x] of Object.entries(v)) if (k !== 'areaServed') walk(x, `${where}.${k}`);
  };
  walk(JSON.parse(jsonLd(block)), '$');
  return problems;
}

test('areaServed Việt Nam on the Organization (also as blog author and publisher) and on each workshop FurnitureStore', () => {
  assert.equal(workshops.length, 2, 'positive control: both workshops built');
  const post = { title: 'Giá bàn ghế cafe', description: 'Bảng giá theo mẫu.', slug: 'gia-ban-ghe-cafe', publishedAt: null, updatedAt: null };
  const blocks = [organizationJsonLd(SITE), blogPostingJsonLd(post, SITE), ...workshops.map((w) => workshopJsonLd(SITE, w))];
  for (const b of blocks) assert.deepEqual(areaServedProblems(b), [], b['@type']);
  const carriers = blocks.map((b) => JSON.parse(jsonLd(b))).flatMap((b) => [b, b.author, b.publisher]).filter((n) => n && 'areaServed' in n);
  assert.deepEqual(carriers.map((n) => [n['@type'], n.areaServed]), [
    ['Organization', VIETNAM], ['Organization', VIETNAM], ['Organization', VIETNAM], ['FurnitureStore', VIETNAM], ['FurnitureStore', VIETNAM],
  ]);
});

test('Product, BreadcrumbList and ItemList carry no areaServed', () => {
  const blocks = [
    productJsonLd(model, { site: SITE, categoryName: 'Ghế cafe' }),
    breadcrumbJsonLd(SITE, [{ name: 'Trang chủ', path: '/' }, { name: 'Ghế Camping', path: '/san-pham/ghe-cafe/ghe-camping/' }]),
    itemListJsonLd(SITE, [model]),
  ];
  for (const b of blocks) {
    assert.deepEqual(areaServedProblems(b), [], b['@type']);
    assert.doesNotMatch(jsonLd(b), /areaServed/, b['@type']);
  }
});

test('the areaServed check rejects a missing, reshaped or misplaced areaServed and any extra field', () => {
  const org = JSON.parse(jsonLd(organizationJsonLd(SITE)));
  const store = JSON.parse(jsonLd(workshopJsonLd(SITE, workshops[0])));
  const { areaServed: _o, ...orgWithout } = org;
  const { areaServed: _s, ...storeWithout } = store;
  const bad = {
    'Organization without areaServed': orgWithout,
    'FurnitureStore without areaServed': storeWithout,
    'areaServed as an array': { ...org, areaServed: [VIETNAM] },
    'areaServed as text': { ...store, areaServed: 'Việt Nam' },
    'areaServed with another name': { ...org, areaServed: { '@type': 'Country', name: 'Vietnam' } },
    'areaServed with another type': { ...store, areaServed: { '@type': 'AdministrativeArea', name: 'Việt Nam' } },
    'blog author without areaServed': { ...blogPostingJsonLd({ title: 'x', description: 'y', slug: 'z', publishedAt: null, updatedAt: null }, SITE), author: orgWithout },
    'Product with areaServed': { ...productJsonLd(model, { site: SITE, categoryName: 'Ghế cafe' }), areaServed: VIETNAM },
    'BreadcrumbList with areaServed': { ...breadcrumbJsonLd(SITE, [{ name: 'Trang chủ', path: '/' }]), areaServed: VIETNAM },
    'ItemList with areaServed': { ...itemListJsonLd(SITE, [model]), areaServed: VIETNAM },
    'ListItem with areaServed': { '@type': 'ItemList', itemListElement: [{ '@type': 'ListItem', areaServed: VIETNAM }] },
    'FurnitureStore with geo': { ...store, geo: { '@type': 'GeoCoordinates', latitude: 10.8, longitude: 106.6 } },
    'FurnitureStore with opening hours': { ...store, openingHours: 'Mo-Su 08:00-20:00' },
    'Organization with an address': { ...org, address: { '@type': 'PostalAddress', postalCode: '700000' } },
  };
  for (const [name, block] of Object.entries(bad)) assert.notDeepEqual(areaServedProblems(block), [], name);
});

test('jsonLd() output cannot close the <script> element and parses back to the input', () => {
  const input = { name: 'Bàn </script><script>alert(1)</script> <!-- x', nested: ['<b>'] };
  const out = jsonLd(input);
  assert.ok(!out.includes('<'));
  assert.deepEqual(JSON.parse(out), input);
});
