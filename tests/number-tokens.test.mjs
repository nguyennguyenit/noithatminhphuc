// src/lib/shop-policy/number-tokens.ts: every policy-kind number of a text as one token (amount and
// canonical unit), in each written form the blog content gate must read, and the numbers it must not
// take for a policy value. The fixtures are written by hand: the module is the gate's list of forms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../src/lib/shop-policy/claim-values.ts';
import { digitsNumber, numberTokens, wordsNumber } from '../src/lib/shop-policy/number-tokens.ts';

/** The tokens of `text` as "n unit" strings, in text order. */
const read = (text) => numberTokens(normalize(text)).map((t) => `${t.n} ${t.unit}`);

test('digits, grouped digits and decimals', () => {
  assert.equal(digitsNumber('3'), 3);
  assert.equal(digitsNumber('500.000'), 500000);
  assert.equal(digitsNumber('2,500,000'), 2500000);
  assert.equal(digitsNumber('1,5'), 1.5);
  assert.equal(digitsNumber('1,500', 1e6), 1.5, 'one group with a factor is a decimal');
  assert.equal(digitsNumber('1.500.000', 1e3), 1500000, 'two groups are thousands whatever the factor');
});

test('numbers in words', () => {
  const cases = {
    một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10,
    'mười một': 11, 'mười lăm': 15, 'hai mươi': 20, 'hai mươi mốt': 21, 'ba mươi': 30, 'ba mươi tư': 34, 'chín mươi lăm': 95,
    'một trăm': 100, 'năm trăm': 500, 'hai trăm linh năm': 205, 'ba trăm lẻ một': 301, 'một trăm hai mươi': 120,
  };
  for (const [words, n] of Object.entries(cases)) assert.equal(wordsNumber(words.split(' ')), n, words);
  for (const words of ['mốt', 'lăm', 'tư', 'mươi', 'trăm', 'hai ba', 'mười mười']) assert.ok(Number.isNaN(wordsNumber(words.split(' '))), words);
});

test('each unit, in digits and in words, as its canonical unit', () => {
  const cases = [
    ['Giao trong 48h.', ['48 giờ']],
    ['Giao trong 48 giờ.', ['48 giờ']],
    // A space between the number and its unit reads the same as none.
    ['Giao trong 48 h.', ['48 giờ']],
    ['Giao trong 36 h.', ['36 giờ']],
    ['Cọc 500.000 ₫.', ['500000 đồng']],
    ['Giảm 30 %.', ['30 %']],
    ['Giao trong ba ngày.', ['3 ngày']],
    ['Đổi trong 2 tuần.', ['2 tuần']],
    ['Đổi trong mười một tháng.', ['11 tháng']],
    ['Bảo hành hai mươi năm.', ['20 năm']],
    ['Bảo hành năm năm.', ['5 năm']],
    ['Giảm 10%.', ['10 %']],
    ['Giảm 12,5 %.', ['12.5 %']],
    ['Cọc 50 phần trăm.', ['50 %']],
    ['Cọc năm mươi phần trăm.', ['50 %']],
    ['Cọc 500.000₫.', ['500000 đồng']],
    ['Cọc 500.000 đ.', ['500000 đồng']],
    ['Cọc 500.000đ.', ['500000 đồng']],
    ['Giá 88.000 đồng.', ['88000 đồng']],
    ['Giá 88.000 VND.', ['88000 đồng']],
    ['Giá 88.000 vnđ.', ['88000 đồng']],
    ['Cọc 1tr.', ['1000000 đồng']],
    ['Cọc 1,5 triệu.', ['1500000 đồng']],
    ['Cọc hai triệu.', ['2000000 đồng']],
    ['Phí 50k.', ['50000 đồng']],
    ['Phí 50 nghìn.', ['50000 đồng']],
    ['Phí 50 ngàn.', ['50000 đồng']],
    ['Cọc năm trăm nghìn.', ['500000 đồng']],
    ['Vốn 2 tỷ.', ['2000000000 đồng']],
    ['Miễn cước 5km.', ['5 km']],
    ['Miễn cước 5 km.', ['5 km']],
    ['Cọc 500.000.', ['500000 đồng']],
    ['Giá 1.200.000, giao sau.', ['1200000 đồng']],
  ];
  for (const [text, want] of cases) assert.deepEqual(read(text), want, text);
});

test('numbers of another unit, clock hours and words that only look like numbers are no tokens', () => {
  for (const text of [
    'Bàn rộng 120 cm.',
    'Mặt dày 25 mm.',
    'Khung inox 304 bền.',
    'Bộ 4 ghế cho quán 20 chỗ.',
    'Bàn dài 1.200 mm.',
    'Ghế chịu tải 150 kg.',
    'Mở cửa lúc 9h.', // a clock time (claim-values.ts timeTokens), not a period
    'Mở cửa lúc 9 h.', // spaced like "9h": a clock time, not a period
    'Giao hàng trong 24 h.', // "24 h" like "24h": a clock time for claim-values.ts, not a period
    'Lớp w-8 h-8 gap-36 h-20.', // CSS, not "8 h" or "36 h"
    'Lớp gap-8 h-20.', // CSS, not "8 h"
    'Sản phẩm đổi mới thiết kế năm nay.',
    'Tư vấn qua Zalo.',
    'Lớp mạ đồng kiểm soát độ bóng.',
    'Gọi 0799169486.',
    'Giảm 30 ly.',
  ]) {
    assert.deepEqual(read(text), [], text);
  }
});

test('places point at the written number and unit', () => {
  const text = normalize('Cọc 1,5 triệu, giao trong hai mươi ngày.');
  assert.deepEqual(numberTokens(text).map((t) => text.slice(t.start, t.end)), ['1,5 triệu', 'hai mươi ngày']);
});
