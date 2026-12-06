// The sources never carry the other phone number or another Google Maps link: the only hotline is
// 0799 169 486, the only map links are the two workshops'. The built output: tests/dist/dist-workshops.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { ALLOWED_MAP_URLS, findForbiddenPhone, mapUrls, textFiles } from './helpers/forbidden-contact.mjs';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

test('the matcher catches the forbidden number in every phone shape, and not a hex id that contains its digits', () => {
  for (const s of ['0905 041 035', '0905041035', '0905.041.035', '0905-041-035', '+84 905 041 035', '+84905041035', 'Gọi 0905 nhé', 'số 041 035', 'tel:0905041035']) {
    assert.notDeepEqual(findForbiddenPhone(s), [], s);
  }
  for (const s of ['0799 169 486', '191e0fa2-b60f-4653-b824-090573a241da', 'ab0905cd', '20905', '090512']) {
    assert.deepEqual(findForbiddenPhone(s), [], s);
  }
  assert.deepEqual(mapUrls('a https://maps.app.goo.gl/abc b https://www.google.com/maps/search/?api=1&query=x c //goo.gl/maps/xyz'), ['https://maps.app.goo.gl/abc', 'https://www.google.com/maps/search/?api=1&query=x', '//goo.gl/maps/xyz']);
});

test('src/ has no trace of the forbidden number and links only the two workshop maps', () => {
  const files = textFiles(SRC);
  assert.ok(files.length > 50, `positive control: ${files.length} source files read`);
  const hits = files.flatMap(({ file, text }) => findForbiddenPhone(text).map((m) => `${file}: ${m}`));
  assert.deepEqual(hits, []);
  const maps = files.flatMap(({ file, text }) => mapUrls(text).map((url) => ({ file, url })));
  assert.deepEqual(maps.filter((m) => !ALLOWED_MAP_URLS.includes(m.url)), [], 'only the two workshop map links');
  assert.deepEqual([...new Set(maps.map((m) => m.url))].sort(), [...ALLOWED_MAP_URLS].sort(), 'both workshop map links are in the sources');
});
