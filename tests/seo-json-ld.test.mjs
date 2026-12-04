// Structured data builders: Product + single Offer, BreadcrumbList, Organization, and the
// <script>-safe serializer. Acceptance: reports/fable-acceptance-dot2.md B13–B15 (plan Q6, Q11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jsonLd } from '../src/lib/seo/json-ld-escape.ts';
import { breadcrumbJsonLd, organizationJsonLd, productJsonLd } from '../src/lib/seo/json-ld.ts';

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
  const p = productJsonLd(model, { site: SITE, categoryName: 'Ghế cafe' });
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

test('Organization carries name, url, logo, telephone and confirmed opening hours (no address until confirmed)', () => {
  const o = organizationJsonLd(SITE);
  assert.deepEqual(o, {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Nội Thất Minh Phúc',
    url: `${SITE}/`,
    logo: `${SITE}/images/logo.png`,
    telephone: '+84799169486',
    openingHoursSpecification: [
      { '@type': 'OpeningHoursSpecification', name: 'Tư vấn', opens: '08:00', closes: '21:00' },
      { '@type': 'OpeningHoursSpecification', name: 'Kho', opens: '08:00', closes: '20:00' },
    ],
  });
});

test('jsonLd() output cannot close the <script> element and parses back to the input', () => {
  const input = { name: 'Bàn </script><script>alert(1)</script> <!-- x', nested: ['<b>'] };
  const out = jsonLd(input);
  assert.ok(!out.includes('<'));
  assert.deepEqual(JSON.parse(out), input);
});
