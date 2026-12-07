// The two workshops (xưởng) are store facts in src/config/site.ts, exactly as the shop gave them:
// name, address, map link; the hotline is the shop's one number. No showroom wording.
import { test } from 'node:test';
import assert from 'node:assert/strict';
// Namespace import: on a tree without the workshop data this test fails on its assertions, not on loading.
import * as site from '../src/config/site.ts';
import * as ld from '../src/lib/seo/json-ld.ts';
import { jsonLd } from '../src/lib/seo/json-ld-escape.ts';

const EXPECTED = [
  { id: 'hcm', name: 'Xưởng Hồ Chí Minh', address: 'Đường 1A, Vĩnh Lộc B, Bình Chánh, Hồ Chí Minh', mapUrl: 'https://maps.app.goo.gl/YMZACVKR5y1SdcBb8' },
  { id: 'hn', name: 'Xưởng Hà Nội', address: 'Đường liên thôn, Phượng Dực, Phú Xuyên, Hà Nội', mapUrl: 'https://maps.app.goo.gl/B9JwCa4grUPTy7Wz5' },
];

test('exactly the two workshops, with the given address and map link, and nothing else', () => {
  assert.ok(Array.isArray(site.workshops), 'src/config/site.ts exports workshops');
  assert.deepEqual(site.workshops.map((w) => ({ id: w.id, name: w.name, address: site.workshopAddress(w), mapUrl: w.mapUrl })), EXPECTED);
  for (const w of site.workshops) {
    assert.deepEqual(Object.keys(w).sort(), ['addressLocality', 'addressRegion', 'id', 'mapUrl', 'name', 'streetAddress'], w.name);
    assert.match(w.name, /^Xưởng /u);
    assert.doesNotMatch(JSON.stringify(w), /showroom|phòng trưng bày/iu, w.name);
  }
  assert.equal(site.contact.hotline, '0799 169 486');
  assert.equal(site.contact.hotlineHref, 'tel:0799169486');
  assert.equal('locations' in site, false, 'the old unconfirmed office/warehouse list is gone');
  assert.equal('mapsHref' in site, false, 'no Google Maps search links built from an address');
});

test('each workshop is one FurnitureStore of the shop, built only from its data and areaServed Việt Nam: no geo, hours, postal code or other listing field', () => {
  assert.equal(typeof ld.workshopJsonLd, 'function', 'src/lib/seo/json-ld.ts exports workshopJsonLd');
  const SITE = 'https://www.noithatminhphuc.com';
  const nodes = site.workshops.map((w) => JSON.parse(jsonLd(ld.workshopJsonLd(SITE, w))));
  assert.deepEqual(nodes[0], {
    '@context': 'https://schema.org',
    '@type': 'FurnitureStore',
    '@id': `${SITE}/#workshop-hcm`,
    name: 'Nội Thất Minh Phúc - Xưởng Hồ Chí Minh',
    address: { '@type': 'PostalAddress', streetAddress: 'Đường 1A, Vĩnh Lộc B', addressLocality: 'Bình Chánh', addressRegion: 'Hồ Chí Minh', addressCountry: 'VN' },
    telephone: '+84799169486',
    url: `${SITE}/lien-he/`,
    hasMap: 'https://maps.app.goo.gl/YMZACVKR5y1SdcBb8',
    areaServed: { '@type': 'Country', name: 'Việt Nam' },
    parentOrganization: { '@id': `${SITE}/#organization` },
  });
  assert.equal(nodes[1]['@id'], `${SITE}/#workshop-hn`);
  assert.deepEqual(nodes[1].parentOrganization, { '@id': `${SITE}/#organization` });
  assert.equal(nodes[1].name, 'Nội Thất Minh Phúc - Xưởng Hà Nội');
  assert.deepEqual(nodes[1].address, { '@type': 'PostalAddress', streetAddress: 'Đường liên thôn, Phượng Dực', addressLocality: 'Phú Xuyên', addressRegion: 'Hà Nội', addressCountry: 'VN' });
  assert.equal(nodes[1].hasMap, 'https://maps.app.goo.gl/B9JwCa4grUPTy7Wz5');
  for (const n of nodes) {
    assert.deepEqual(Object.keys(n).sort(), ['@context', '@id', '@type', 'address', 'areaServed', 'hasMap', 'name', 'parentOrganization', 'telephone', 'url']);
    assert.doesNotMatch(JSON.stringify(n), /geo|openingHours|postalCode|priceRange|image|aggregateRating|review|brand/, n.name);
    assert.deepEqual(n.areaServed, { '@type': 'Country', name: 'Việt Nam' }, n.name);
    // A workshop address line is the JSON-LD address parts joined, so the page and the JSON-LD cannot disagree.
    const { streetAddress, addressLocality, addressRegion } = n.address;
    assert.ok(site.workshops.some((w) => site.workshopAddress(w) === `${streetAddress}, ${addressLocality}, ${addressRegion}`));
  }
});
