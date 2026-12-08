// The policy copy src/config/site.ts hands to pages (hours lines, warranty FAQ answer, warranty
// item of the reasons list and the service band, the header's warranty period) is the claim text
// of src/data/shop-policy.json, word for word, and changes when the JSON changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimText, policyPage } from '../src/lib/shop-policy/shop-policy.ts';
import { faqs, serviceHighlights, shopHours, storeFacts, warrantyHighlight, warrantyPeriod } from '../src/config/site.ts';

test('the hours lines are the hours claims, word for word', () => {
  assert.deepEqual(shopHours(), [claimText('consultationHours'), claimText('warehouseHours')]);
});

test('the warranty FAQ answer is the warranty policy page, claim by claim', () => {
  const answers = faqs.filter((f) => f.a === policyPage('bao-hanh').items.map((i) => i.text).join(' '));
  assert.equal(answers.length, 1, 'exactly one FAQ answers with the warranty page claims');
  for (const item of policyPage('bao-hanh').items) assert.ok(answers[0].a.includes(item.text), item.id);
});

test('the warranty item of the reasons list and of the service band is the warranty and exchange claims', () => {
  const expected = { title: claimText('warranty'), text: claimText('exchange7Days') };
  assert.deepEqual(warrantyHighlight(), expected);
  assert.deepEqual(serviceHighlights().filter((i) => i.icon === 'shield').map(({ title, text }) => ({ title, text })), [expected]);
});

test('the header warranty period is read from the warranty claim, and a reworded claim fails the build', () => {
  assert.equal(`Bảo hành ${storeFacts.warranty.value}.`, claimText('warranty'));
  assert.equal(storeFacts.warranty.confirmed, true);
  assert.equal(warrantyPeriod('Bảo hành 18 tháng.'), '18 tháng');
  for (const reworded of ['Bảo hành.', 'Bảo hành 1 năm', 'Đổi mới trong 7 ngày.', 'bảo hành 1 năm.', '']) {
    assert.throws(() => warrantyPeriod(reworded), /must read "Bảo hành <period>\."/u, JSON.stringify(reworded));
  }
});
