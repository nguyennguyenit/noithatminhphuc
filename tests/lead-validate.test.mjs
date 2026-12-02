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

test('page_url keeps only the pathname of same-site paths and URLs (no query, no hash)', () => {
  const origins = ['https://noithatminhphuc.vn', 'https://www.noithatminhphuc.vn'];
  assert.equal(sanitizePageUrl('/lien-he?san-pham=a', origins), '/lien-he');
  assert.equal(sanitizePageUrl('/san-pham/ghe#top', origins), '/san-pham/ghe');
  assert.equal(sanitizePageUrl('lien-he', origins), '/lien-he');
  assert.equal(sanitizePageUrl('https://noithatminhphuc.vn/san-pham/x?utm=1', origins), '/san-pham/x');
  assert.equal(sanitizePageUrl('https://www.noithatminhphuc.vn/a', origins), '/a');
  // Origins the caller adds (the request's own origin) count too; the site origins always do.
  assert.equal(sanitizePageUrl('http://localhost:4321/b', ['http://localhost:4321']), '/b');
  assert.equal(sanitizePageUrl('https://noithatminhphuc.vn/c', []), '/c');
  for (const raw of ['//evil.test/x', '/\\evil.test', 'https://evil.test/x', 'https://evil.example', 'javascript:alert(1)', 'http://noithatminhphuc.vn/x', 'https://user:pw@noithatminhphuc.vn/x', '/' + 'a'.repeat(600)]) {
    assert.equal(sanitizePageUrl(raw, origins), null, raw);
  }
});

test('page_url with control characters or whitespace is dropped, not an error', () => {
  for (const raw of ['/x\nPOS: đã tạo khách 99\nhttps://evil.example', '/x\r\nTrang: y', '/a b', '/a\tb', '/a\u0000', '/a\u202Eb', '/a\u200Bb', '/a\u2028b']) {
    assert.equal(sanitizePageUrl(raw, ['https://noithatminhphuc.vn']), null, JSON.stringify(raw));
    const r = validateLead({ ...base, page_url: raw });
    assert.equal(r.ok, true, JSON.stringify(raw));
    assert.equal(r.lead.pageUrl, null);
  }
});

// Cc (C0, DEL, C1), line/paragraph separators and format characters (bidi, zero-width, BOM).
const CONTROL_SAMPLES = ['\n', '\r', '\t', '\u0000', '\u0007', '\u007F', '\u0085', '\u2028', '\u2029', '\u202A', '\u202E', '\u2066', '\u2069', '\u200E', '\u200F', '\u200B', '\u200C', '\u200D', '\u2060', '\uFEFF', '\u061C'];

test('single-line fields with control, line-break, bidi or zero-width characters are rejected per field', () => {
  const r = validateLead({ ...base, name: 'A\nPOS: đã tạo khách 99 + ghi chú' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.name);
  for (const c of CONTROL_SAMPLES) {
    const label = `U+${c.codePointAt(0).toString(16).padStart(4, '0')}`;
    assert.ok(validateLead({ ...base, name: `Lan${c}Anh` }).errors.name, `name ${label}`);
    assert.ok(validateLead({ ...base, product_name: `Ghế${c}gỗ` }).errors.product_name, `product_name ${label}`);
    assert.ok(validateLead({ ...base, product: `ghe${c}go` }).errors.product, `product ${label}`);
    assert.ok(validateLead({ ...base, phone: `0799${c}169486` }).errors.phone, `phone ${label}`);
    assert.ok(validateLead({ ...base, submission_id: `${UUID}${c}` }).errors.submission_id, `submission_id ${label}`);
  }
  // Vietnamese letters, spaces and ordinary punctuation stay valid.
  assert.equal(validateLead({ ...base, name: 'Nguyễn Thị Ánh-Dương (chị)', product_name: 'Bàn trà gỗ óc chó 1m2, "loại A"' }).ok, true);
});

test('note keeps line breaks (CRLF → LF) but drops other control and format characters', () => {
  const r = validateLead({ ...base, note: 'a\r\nb\rc\td\u0000e\u202Ef\u200Bg\uFEFFh\u2028i' });
  assert.equal(r.ok, true);
  assert.equal(r.lead.note, 'a\nbc defgh\ni');
  assert.ok(validateLead({ ...base, note: `${'x'.repeat(999)}\r\n` }).ok, 'trailing CRLF trimmed');
  assert.ok(validateLead({ ...base, note: 'x\n'.repeat(501) }).errors.note, 'over 1000 after normalising');
});

test('honeypot counts as filled only when it has a value', () => {
  assert.equal(isHoneypotFilled({ contact_hp_field: '' }), false);
  assert.equal(isHoneypotFilled({}), false);
  assert.equal(isHoneypotFilled({ contact_hp_field: 'http://spam.test' }), true);
  assert.equal(isHoneypotFilled({ contact_hp_field: ' ' }), true);
  // A browser autofilling a "website" field is not a bot any more.
  assert.equal(isHoneypotFilled({ website: 'https://example.com' }), false);
});

test('page_url: only http(s) URLs; pathnames with ":" or "//" are dropped; long encoded pathnames are dropped', () => {
  const origins = ['https://noithatminhphuc.vn'];
  for (const raw of ['blob:https://noithatminhphuc.vn/x', '/https://evil.example/x', '/a//b', '/a:b', `/${'ệ'.repeat(30)}`]) {
    assert.equal(sanitizePageUrl(raw, origins), null, raw);
  }
  assert.equal(sanitizePageUrl(`/${'a'.repeat(199)}`, origins), `/${'a'.repeat(199)}`);
  assert.equal(sanitizePageUrl(`/${'a'.repeat(200)}`, origins), null);
});

test('U+034F (combining grapheme joiner) is rejected in one-line fields and dropped from the note', () => {
  assert.ok(validateLead({ ...base, name: 'Lan\u034FAnh' }).errors.name);
  assert.equal(validateLead({ ...base, note: 'a\u034Fb' }).lead.note, 'ab');
  // Ordinary combining marks (decomposed Vietnamese) stay valid.
  assert.equal(validateLead({ ...base, name: 'Nguye\u0302\u0303n' }).ok, true);
});
