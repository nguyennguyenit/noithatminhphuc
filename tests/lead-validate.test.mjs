// Run: pnpm test  (node --test; Node >= 22.18 strips TS types natively)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVnPhone, validateLead, sanitizePageUrl, isHoneypotFilled } from '../src/lib/lead/validate.ts';

const UUID = '3f2b8c1e-9a4d-4c1b-8e2f-1a2b3c4d5e6f';
const base = { name: 'Nguyễn Văn A', phone: '0799169486', consent: 'on', submission_id: UUID };

test('Vietnamese mobile numbers in common spellings normalise to 0xxxxxxxxx', () => {
  for (const raw of ['0799169486', '+84799169486', '84 799 169 486', '0799.169.486', '0799-169-486', ' (+84) 799 169 486 ', '+84 912 345 678']) {
    assert.match(normalizeVnPhone(raw), /^0[35789]\d{8}$/, raw);
  }
  assert.equal(normalizeVnPhone('+84799169486'), '0799169486');
  assert.equal(normalizeVnPhone('84 799 169 486'), '0799169486');
});

test('short, alphabetic, 11-digit, landline or unknown-prefix numbers are rejected', () => {
  for (const raw of ['12345', 'abc', '0799abc486', '07991694861', '02838123456', '0199169486', '0499169486', '+8479916948', '', '   ', undefined, 799169486]) {
    assert.equal(normalizeVnPhone(raw), null, String(raw));
  }
});

test('a valid lead is trimmed and normalised', () => {
  const r = validateLead({ ...base, name: '  Chị Lan ', phone: '+84 799 169 486', note: ' cần 10 ghế ', product: 'ghe-cafe-go', product_name: 'Ghế cafe gỗ', page_url: '/san-pham/ghe' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.lead, {
    name: 'Chị Lan',
    phone: '0799169486',
    note: 'cần 10 ghế',
    productSlug: 'ghe-cafe-go',
    productName: 'Ghế cafe gỗ',
    pageUrl: '/san-pham/ghe',
    submissionId: UUID,
  });
});

test('name must be 1–80 characters after trim, never only whitespace', () => {
  assert.ok(validateLead({ ...base, name: '   ' }).errors.name);
  assert.ok(validateLead({ ...base, name: undefined }).errors.name);
  assert.ok(validateLead({ ...base, name: 'a'.repeat(81) }).errors.name);
  assert.equal(validateLead({ ...base, name: 'a'.repeat(80) }).ok, true);
});

test('note ≤ 1000, product slug [a-z0-9-] ≤ 120, product_name ≤ 160', () => {
  assert.ok(validateLead({ ...base, note: 'x'.repeat(1001) }).errors.note);
  assert.equal(validateLead({ ...base, note: 'x'.repeat(1000) }).ok, true);
  assert.ok(validateLead({ ...base, product: 'Ghe Cafe' }).errors.product);
  assert.ok(validateLead({ ...base, product: '../etc' }).errors.product);
  assert.ok(validateLead({ ...base, product: 'a'.repeat(121) }).errors.product);
  assert.ok(validateLead({ ...base, product_name: 'x'.repeat(161) }).errors.product_name);
  const noProduct = validateLead({ ...base, product: '', product_name: '' });
  assert.equal(noProduct.lead.productSlug, null);
  assert.equal(noProduct.lead.productName, null);
});

test('consent must be exactly "on"; submission_id must be a uuid when present', () => {
  for (const consent of [undefined, '', 'off', 'true', true]) assert.ok(validateLead({ ...base, consent }).errors.consent, String(consent));
  assert.ok(validateLead({ ...base, submission_id: 'not-a-uuid' }).errors.submission_id);
  assert.equal(validateLead({ ...base, submission_id: '' }).lead.submissionId, null);
});

test('several bad fields are all reported at once', () => {
  const r = validateLead({ name: '', phone: '12345', consent: '' });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ['consent', 'name', 'phone']);
});

test('page_url keeps same-site paths and URLs only', () => {
  const origins = ['https://noithatminhphuc.vn'];
  assert.equal(sanitizePageUrl('/lien-he?san-pham=a', origins), '/lien-he?san-pham=a');
  assert.equal(sanitizePageUrl('https://noithatminhphuc.vn/san-pham/x', origins), 'https://noithatminhphuc.vn/san-pham/x');
  for (const raw of ['//evil.test/x', '/\\evil.test', 'https://evil.test/x', 'javascript:alert(1)', 'http://noithatminhphuc.vn/x', 'lien-he', '/' + 'a'.repeat(600)]) {
    assert.equal(sanitizePageUrl(raw, origins), null, raw);
  }
});

test('honeypot counts as filled only when it has a value', () => {
  assert.equal(isHoneypotFilled({ website: '' }), false);
  assert.equal(isHoneypotFilled({}), false);
  assert.equal(isHoneypotFilled({ website: 'http://spam.test' }), true);
  assert.equal(isHoneypotFilled({ website: ' ' }), true);
});
