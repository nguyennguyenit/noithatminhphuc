// The two workshops (xưởng) are store facts in src/config/site.ts, exactly as the shop gave them:
// name, address, map link; the hotline is the shop's one number. No showroom wording.
import { test } from 'node:test';
import assert from 'node:assert/strict';
// Namespace import: on a tree without the workshop data this test fails on its assertions, not on loading.
import * as site from '../src/config/site.ts';

const EXPECTED = [
  { name: 'Xưởng Hồ Chí Minh', address: 'Đường 1A, Vĩnh Lộc B, Bình Chánh, Hồ Chí Minh', mapUrl: 'https://maps.app.goo.gl/YMZACVKR5y1SdcBb8' },
  { name: 'Xưởng Hà Nội', address: 'Đường liên thôn, Phượng Dực, Phú Xuyên, Hà Nội', mapUrl: 'https://maps.app.goo.gl/B9JwCa4grUPTy7Wz5' },
];

test('exactly the two workshops, with the given address and map link, and nothing else', () => {
  assert.ok(Array.isArray(site.workshops), 'src/config/site.ts exports workshops');
  assert.deepEqual(site.workshops.map((w) => ({ name: w.name, address: site.workshopAddress(w), mapUrl: w.mapUrl })), EXPECTED);
  for (const w of site.workshops) {
    assert.deepEqual(Object.keys(w).sort(), ['addressLocality', 'addressRegion', 'mapUrl', 'name', 'streetAddress'], w.name);
    assert.match(w.name, /^Xưởng /u);
    assert.doesNotMatch(JSON.stringify(w), /showroom|phòng trưng bày/iu, w.name);
  }
  assert.equal(site.contact.hotline, '0799 169 486');
  assert.equal(site.contact.hotlineHref, 'tel:0799169486');
  assert.equal('locations' in site, false, 'the old unconfirmed office/warehouse list is gone');
  assert.equal('mapsHref' in site, false, 'no Google Maps search links built from an address');
});
