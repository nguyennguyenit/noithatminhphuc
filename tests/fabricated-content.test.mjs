// The deny-list matcher of the blog content gate (tests/helpers/fabricated-content.mjs): the list
// read where a post speaks for the shop (the default), and the short list read anywhere in a post.
// The site's own copy is guarded by the visible-copy ledger (tests/dist/copy-ledger.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANYWHERE_PATTERNS, SHOP_VOICE_PATTERNS, findFabricated } from './helpers/fabricated-content.mjs';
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
  'Xưởng Hồ Chí Minh: Đường 1A, Vĩnh Lộc B, Bình Chánh, Hồ Chí Minh',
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

test('a claim confirmed in src/data/shop-policy.json passes the matcher; a deny-list word beside it is still caught', () => {
  const claims = confirmedClaimTexts();
  assert.ok(claims.some((c) => c.startsWith('Bảo hành 1 năm')), 'positive control: the warranty claim is in the data');
  assert.ok(claims.some((c) => /miễn phí/u.test(c)), 'positive control: a claim with "miễn phí" is in the data');
  for (const claim of claims) {
    assert.deepEqual(findFabricated(claim), [], claim);
    assert.deepEqual(findFabricated(`Chính sách của Nội Thất Minh Phúc: ${claim} Liên hệ đặt hàng`), [], claim);
  }
  // The matcher knows one warranty period as fabricated (5 năm); any other period is the policy
  // check's to compare (src/lib/blog/policy-claims.ts).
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

test('"toàn quốc" after a delivery or sales verb of its clause is the nationwide delivery claim; with no such verb before it, or with another fabricated phrase, it is caught', () => {
  for (const sentence of [
    'Giao hàng toàn quốc.', 'Shop ship toàn quốc.', 'Chúng tôi vận chuyển hàng toàn quốc.', 'SHIP HÀNG TOÀN QUỐC', 'Vận chuyển  toàn quốc.', 'Giao toàn quốc.',
    'Nội Thất Minh Phúc tư vấn và giao hàng toàn quốc.', 'Bán và giao hàng toàn quốc, có kho hai miền.', 'Nơi cung cấp bàn ghế cafe toàn quốc', 'Gửi hàng đi các tỉnh trên toàn quốc.',
  ]) {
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
    // A count or a ranking between the verb and "toàn quốc" is a boast, not where the shop delivers.
    ['Thương hiệu bán chạy số 1 toàn quốc.', 'toàn quốc'],
    ['Giao hàng nhanh nhất toàn quốc.', 'toàn quốc'],
    ['Cung cấp bàn ghế uy tín hàng đầu toàn quốc.', 'toàn quốc'],
    ['Phục vụ hơn 5000 quán cafe toàn quốc.', 'toàn quốc'],
    ['Freeship nội thành.', 'Freeship'],
  ]) {
    assert.ok(findFabricated(sentence).includes(phrase), `${sentence} → ${JSON.stringify(findFabricated(sentence))}`);
  }
});

test('"đổi trả miễn phí" with the free exchange claim\'s condition in its sentence passes; any other "miễn phí" is caught, in the same sentence too', () => {
  for (const sentence of [
    'Hàng lỗi do Minh Phúc hoặc khác mô tả được đổi trả miễn phí',
    'Minh Phúc đổi trả miễn phí nếu hàng lỗi do Minh Phúc.',
    'Đổi trả miễn phí khi hàng lỗi do sản xuất hoặc không giống mô tả.',
    'Hàng khác mô tả thì được đổi miễn phí.',
    'Lỗi của shop được đổi trả hàng miễn phí; hỏng do sử dụng thì sửa có phí.',
    'ĐỔI TRẢ MIỄN PHÍ NẾU SAI MÔ TẢ',
  ]) {
    assert.deepEqual(findFabricated(sentence), [], sentence);
  }
  for (const [sentence, phrase] of [
    // No condition, or the condition in another sentence.
    ['Minh Phúc đổi trả miễn phí.', 'miễn phí'],
    ['Đổi trả miễn phí trong mọi trường hợp.', 'miễn phí'],
    ['Hàng lỗi do Minh Phúc. Đổi trả miễn phí.', 'miễn phí'],
    // Another free service beside the claim.
    ['Tư vấn miễn phí, hàng lỗi do Minh Phúc được đổi trả miễn phí.', 'miễn phí'],
    ['Hàng lỗi do Minh Phúc được đổi trả miễn phí, giao hàng miễn phí.', 'miễn phí'],
    ['Hàng lỗi do Minh Phúc được đổi trả miễn phí ship hai chiều.', 'miễn phí'],
    ['Giao hàng miễn phí cho hàng lỗi sản xuất.', 'miễn phí'],
    // Another fabricated phrase beside the claim.
    ['Hàng lỗi do Minh Phúc được đổi trả miễn phí trọn đời.', 'trọn đời'],
    ['Hàng sai mô tả được đổi trả miễn phí, freeship nội thành.', 'freeship'],
  ]) {
    assert.ok(findFabricated(sentence).includes(phrase), `${sentence} → ${JSON.stringify(findFabricated(sentence))}`);
  }
});

test('the "anywhere" voice reads only the short list: promises and product words are trade knowledge there', () => {
  assert.ok(ANYWHERE_PATTERNS.length > 0 && SHOP_VOICE_PATTERNS.length > ANYWHERE_PATTERNS.length, 'positive control: two lists');
  for (const sentence of ['Ghế Coffee Oak', '69 đường 39 Van Phuc City, Hiệp Bình Phước', '8:00 - 21:00 (T2 - CN)', 'Sao chép', 'ghế caming']) {
    assert.notDeepEqual(findFabricated(sentence, 'anywhere'), [], sentence);
    assert.notDeepEqual(findFabricated(sentence), [], `shop voice reads the short list too: ${sentence}`);
  }
  for (const sentence of [
    'Gỗ tự nhiên dễ cong vênh khi gặp ẩm.', 'Phong cách Bắc Âu hợp ghế Eames chân gỗ.', 'Nhiều nơi miễn phí giao nội thành.', 'Một số xưởng bảo hành 5 năm cho khung nhôm đúc.',
    'Hàng thanh lý tồn kho rẻ hơn hàng mới.', 'Quán ở Đông Anh, Hà Nội.', 'Chuỗi quán phủ khắp toàn quốc.', 'Hỏi ý kiến chuyên gia thiết kế.',
  ]) {
    assert.notDeepEqual(findFabricated(sentence), [], `positive control, shop voice: ${sentence}`);
    assert.deepEqual(findFabricated(sentence, 'anywhere'), [], sentence);
  }
});
