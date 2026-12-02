// Run: pnpm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { headingId, tableOfContents } from '../src/lib/utils.ts';

test('tableOfContents lists h2/h3 blocks with ids matching the rendered headings', () => {
  const body = [
    { _type: 'block', style: 'normal', children: [{ text: 'Mở bài' }] },
    { _type: 'block', style: 'h2', children: [{ text: 'Ghế ' }, { text: 'nhựa' }] },
    { _type: 'block', style: 'h3', children: [{ text: 'Lưu ý khi chọn' }] },
    { _type: 'image' },
    { _type: 'block', style: 'h2', children: [{ text: '   ' }] },
  ];
  assert.deepEqual(tableOfContents(body), [
    { id: headingId('Ghế nhựa'), text: 'Ghế nhựa', level: 2 },
    { id: headingId('Lưu ý khi chọn'), text: 'Lưu ý khi chọn', level: 3 },
  ]);
});

test('headingId is a stable ascii anchor and tableOfContents tolerates a missing body', () => {
  assert.equal(headingId('Ghế vải bố / dù'), 'muc-ghe-vai-bo-du');
  assert.deepEqual(tableOfContents(undefined), []);
});
