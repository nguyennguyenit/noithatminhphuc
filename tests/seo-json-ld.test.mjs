// Structured data builders: Product + single Offer, BreadcrumbList, ItemList, Organization, BlogPosting,
// and the <script>-safe serializer. Acceptance: reports/fable-acceptance-dot2.md B13–B15 (plan Q6, Q11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jsonLd } from '../src/lib/seo/json-ld-escape.ts';
import { jsonLdTemplate } from '../src/lib/copy-text.ts';
import { blogPostingJsonLd, breadcrumbJsonLd, itemListJsonLd, organizationJsonLd, productJsonLd } from '../src/lib/seo/json-ld.ts';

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

test('Product has exactly the allowed keys and one Offer priced as a number', () => {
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

// Hours are not published in schema.org: the days of the week are not confirmed and the SEO rule
// keeps hours out of JSON-LD (Trà 03/12 12:33; removed in #15, 9666894). They are shown as claim text.
test('Organization carries exactly name, url, logo and telephone: no opening hours, no address', () => {
  const o = organizationJsonLd(SITE);
  assert.deepEqual(o, {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Nội Thất Minh Phúc',
    url: `${SITE}/`,
    logo: `${SITE}/images/logo.png`,
    telephone: '+84799169486',
  });
  assert.doesNotMatch(JSON.stringify(o), /openingHours/);
  const keys = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys.push(k); walk(x); }
  };
  walk(o);
  assert.deepEqual(keys.filter((k) => /^openingHours/i.test(k)), []);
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

test('jsonLd() output cannot close the <script> element and parses back to the input', () => {
  const input = { name: 'Bàn </script><script>alert(1)</script> <!-- x', nested: ['<b>'] };
  const out = jsonLd(input);
  assert.ok(!out.includes('<'));
  assert.deepEqual(JSON.parse(out), input);
});
