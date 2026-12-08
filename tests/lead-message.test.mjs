// Run: pnpm test. Telegram text composition: always within budget, status lines never lost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeTelegramText, TELEGRAM_TEXT_BUDGET } from '../src/lib/lead/message.ts';

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const base = { name: 'Chị Lan', phone: '0799169486', productSlug: 'ghe-go', productName: 'Ghế gỗ', pageUrl: '/san-pham/ghe-go', submissionId: null };

function noteLinesOf(text) {
  const lines = text.split('\n');
  const start = lines.indexOf('Ghi chú:');
  const end = lines.findIndex((l) => l.startsWith('Trang: '));
  return lines.slice(start + 1, end);
}

test('oversized customer text is cut by code point with "…"; POS line and breaker warning survive; every note line quoted', () => {
  const note = Array.from({ length: 200 }, (_, i) => `😀 dòng ${i} https://evil.example/${'ệ'.repeat(20)}`).join('\n');
  const warning = 'CẢNH BÁO: cầu dao POS vừa mở (quá 30 lead/giờ).';
  const text = composeTelegramText({ receipt: 'MP-AAAAAA', posFlag: 'tạm khoá (cầu dao)', warning, lead: { ...base, note } });
  assert.ok(text.length <= TELEGRAM_TEXT_BUDGET, `length ${text.length}`);
  assert.ok(TELEGRAM_TEXT_BUDGET < 4096);
  assert.match(text, /^POS: tạm khoá \(cầu dao\)$/m);
  assert.ok(text.includes(warning));
  assert.match(text, /^Trang: \/san-pham\/ghe-go$/m);
  assert.ok(!LONE_SURROGATE.test(text), 'no half emoji');
  const quoted = noteLinesOf(text);
  assert.ok(quoted.length > 10 && quoted.length < 200);
  assert.ok(quoted.every((l) => l.startsWith('> ')), quoted.find((l) => !l.startsWith('> ')));
  assert.ok(quoted.at(-1).endsWith('…'));
  assert.ok(!/https?:\/\//.test(text));
});

test('a note that fits is kept whole, without "…"', () => {
  const text = composeTelegramText({ receipt: 'MP-AAAAAA', posFlag: 'tắt', warning: null, lead: { ...base, note: 'a\nb' } });
  assert.deepEqual(noteLinesOf(text), ['> a', '> b']);
  assert.ok(!text.includes('…'));
});

test('the Trang: line is defanged too', () => {
  const text = composeTelegramText({ receipt: 'MP-AAAAAA', posFlag: 'tắt', warning: null, lead: { ...base, note: '', pageUrl: '/https://evil.example/x' } });
  assert.match(text, /^Trang: \/hxxps:\/\/evil\.example\/x$/m);
});

test('product line never repeats the slug: "slug (slug)" → "slug"', () => {
  const text = composeTelegramText({ receipt: 'MP-AAAAAA', posFlag: 'tắt', warning: null, lead: { ...base, note: '', productSlug: 'ghe-go', productName: 'ghe-go' } });
  assert.match(text, /^Sản phẩm: ghe-go$/m);
  const named = composeTelegramText({ receipt: 'MP-AAAAAA', posFlag: 'tắt', warning: null, lead: { ...base, note: '' } });
  assert.match(named, /^Sản phẩm: Ghế gỗ \(ghe-go\)$/m);
});
