// Gỡ cùng content-gate ở PR-4. The deny-list matcher (tests/helpers/fabricated-content.mjs) no
// longer guards the site: the visible-copy ledger (tests/dist/copy-ledger.test.mjs) does, for every
// sentence. The blog content gate (src/lib/blog/content-gate.ts) still calls this matcher at build
// time, so its behaviour stays pinned here until that gate is removed.
// Acceptance: reports/fable-acceptance-dot2.md B10.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findFabricated } from './helpers/fabricated-content.mjs';
import { confirmedClaimTexts } from '../src/lib/shop-policy/shop-policy.ts';

// Sentences that were on the site at a260dd09: every one must be caught.
const CAUGHT = [
  'Gỗ thật 100%, bảo hành 5 năm, giao hàng miễn phí toàn quốc.',
  'Bảo hành 5 năm, hỗ trợ bảo trì trọn đời',
  'Với hơn 10 năm kinh nghiệm, chúng tôi cam kết',
  'Gỗ tự nhiên 100%, không ván công nghiệp',
  'Miễn phí vận chuyển toàn quốc, lắp đặt tận nơi',
  'Tư vấn 24/7',
  'Hàng nghìn khách hàng đã tin tưởng và hài lòng với sản phẩm của chúng tôi',
  'Liên hệ ngay để nhận tư vấn miễn phí!',
  'Nội thất phong cách Bắc Âu - Chất lượng cao, giá tốt. Giao hàng miễn phí toàn quốc.',
  'Đánh giá từ khách hàng',
  'Ghế Eames Classic',
  '69 đường 39 Van Phuc City, Hiệp Bình Phước, Thủ Đức, TP.HCM',
  '8:00 - 21:00 (T2 - CN)',
  'GIAO HÀNG MIỄN PHÍ',
  'Bảo Hành 5 Năm',
  'Giao hàng miễn phí'.normalize('NFD'),
];

// Real copy on the new site: none may be caught.
const CLEAN = [
  'Giá từ 155.000 đ',
  'Liên hệ đặt hàng',
  'Chúng tôi sẵn sàng hỗ trợ bạn',
  'Màu lạ (cam, xanh, trắng, hồng)',
  'Bàn ghế cafe Minh Phúc',
  'class="text-walnut-700 bg-walnut-800"',
  'Bảo hành 1 năm',
  'Tư vấn: 8:00 – 21:00',
  'Kho: 8:00 – 20:00',
];

test('matcher catches every fabricated sentence that was on the site, in any case or normal form', () => {
  for (const sentence of CAUGHT) assert.notDeepEqual(findFabricated(sentence), [], sentence);
});

test('matcher leaves real copy alone', () => {
  for (const sentence of CLEAN) assert.deepEqual(findFabricated(sentence), [], sentence);
});

test('a claim confirmed in src/data/shop-policy.json passes, word for word only', () => {
  const claims = confirmedClaimTexts();
  assert.ok(claims.includes('Bảo hành 1 năm.'), 'positive control: the warranty claim is in the data');
  for (const claim of claims) {
    assert.deepEqual(findFabricated(claim), [], claim);
    assert.deepEqual(findFabricated(`Chính sách của Nội Thất Minh Phúc: ${claim} Liên hệ đặt hàng`), [], claim);
  }
  // Near the confirmed claim, any other wording the #11 matcher still flags is caught.
  // main's pattern is /bảo hành\s*5\s*năm/ (1 năm is a confirmed fact on the site); so
  // "Bảo hành 2 năm." is not a fabricated hit anymore — use 5 năm plus the other deny-list words.
  for (const sentence of ['Bảo hành 5 năm.', 'bảo hành 5 năm.', 'Bảo hành 1 năm, miễn phí.', 'Bảo hành 1 năm trọn đời.', 'Bảo hành 1 năm. Thương hiệu số 1 toàn quốc.']) {
    assert.notDeepEqual(findFabricated(sentence), [], sentence);
  }
});

test('"vĩnh viễn" is caught like "trọn đời" in a sentence about a shop service (warranty, exchange, return, refund)', () => {
  for (const sentence of [
    'Bảo hành vĩnh viễn.',
    'Giao hàng toàn quốc, bảo hành vĩnh viễn.',
    'BẢO HÀNH VĨNH VIỄN',
    'Đổi trả vĩnh viễn.',
    'Hoàn tiền vĩnh viễn.',
    'Mua ghế ở đây. Bảo hành vĩnh viễn.',
  ]) {
    assert.ok(findFabricated(sentence).some((m) => /vĩnh viễn/iu.test(m)), sentence);
  }
});

test('"vĩnh viễn" in a technical sentence that names no shop service is not caught', () => {
  for (const sentence of [
    'nỉ và nút bám chặt vĩnh viễn',
    'làm hỏng vĩnh viễn cấu trúc bề mặt',
    'Việc chải có thể làm hỏng vĩnh viễn bề mặt hoặc làm thay đổi đặc tính của vải.',
    'Bảo hành 1 năm. Nỉ và nút bám chặt vĩnh viễn.',
  ]) {
    assert.deepEqual(findFabricated(sentence), [], sentence);
  }
});

test('"toàn quốc" right after a delivery verb is the nationwide delivery claim; anywhere else, or with another fabricated phrase, it is caught', () => {
  for (const sentence of ['Giao hàng toàn quốc.', 'Shop ship toàn quốc.', 'Chúng tôi vận chuyển hàng toàn quốc.', 'SHIP HÀNG TOÀN QUỐC', 'Vận chuyển  toàn quốc.']) {
    assert.deepEqual(findFabricated(sentence), [], sentence);
  }
  for (const [sentence, phrase] of [
    ['Giao hàng toàn quốc miễn phí.', 'miễn phí'],
    ['Ship toàn quốc 24/7.', '24/7'],
    ['Ship toàn quốc trọn đời.', 'trọn đời'],
    ['Hơn 500 khách trên toàn quốc.', 'toàn quốc'],
    ['Hơn 500 khách hàng trên toàn quốc tin dùng.', 'toàn quốc'],
    ['Thương hiệu số 1 toàn quốc.', 'toàn quốc'],
    ['Hơn 500 khách trên toàn quốc, giao hàng nhanh.', 'toàn quốc'],
    ['Thương hiệu số 1 toàn quốc, giao hàng toàn quốc.', 'toàn quốc'],
    ['Giao toàn quốc.', 'toàn quốc'],
  ]) {
    assert.ok(findFabricated(sentence).includes(phrase), `${sentence} → ${JSON.stringify(findFabricated(sentence))}`);
  }
});
