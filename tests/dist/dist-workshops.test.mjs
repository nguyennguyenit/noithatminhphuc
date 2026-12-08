// The two workshops in the built site: every page's footer and /lien-he/ show both, with the
// shop's one hotline and each workshop's own Google Maps link. The build (static output, the
// Worker bundle and the rendered /lien-he) never carries the other phone number or another map link.
// Constants are written by hand. Run: pnpm build && pnpm test:dist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse } from 'node-html-parser';
import { ALLOWED_MAP_URLS, findForbiddenPhone, mapUrls, textFiles } from '../helpers/forbidden-contact.mjs';
import { STATIC, assertFreshBuild, builtPages } from './dist-helpers.mjs';

assertFreshBuild();

const HOTLINE = '0799 169 486';
const WORKSHOPS = [
  { name: 'Xưởng Hồ Chí Minh', address: 'Đường 1A, Vĩnh Lộc B, Bình Chánh, Hồ Chí Minh', map: 'https://maps.app.goo.gl/YMZACVKR5y1SdcBb8' },
  { name: 'Xưởng Hà Nội', address: 'Đường liên thôn, Phượng Dực, Phú Xuyên, Hà Nội', map: 'https://maps.app.goo.gl/B9JwCa4grUPTy7Wz5' },
];
const squash = (s) => s.replace(/\s+/g, ' ').trim();

/** The workshops listed under `root`: name, address, hotline link and map link of each item. */
function listed(root) {
  return root.querySelectorAll('[data-workshop]').map((li) => {
    const text = squash(li.text);
    const map = li.querySelectorAll('a').find((a) => a.getAttribute('href')?.startsWith('https://maps.app.goo.gl/'));
    return {
      name: WORKSHOPS.find((w) => text.includes(w.name))?.name ?? text,
      address: WORKSHOPS.find((w) => text.includes(w.address))?.address ?? null,
      tel: li.querySelector('a[href="tel:0799169486"]')?.text.trim() ?? null,
      map: map?.getAttribute('href') ?? null,
      mapNewTab: map ? map.getAttribute('target') === '_blank' && /noopener/.test(map.getAttribute('rel') ?? '') : false,
    };
  });
}
const want = WORKSHOPS.map((w) => ({ name: w.name, address: w.address, tel: HOTLINE, map: w.map, mapNewTab: true }));

test('every page footer lists both workshops with address, hotline and Google Maps link', async () => {
  const pages = await builtPages();
  assert.ok(pages.size >= 35 && pages.has('/') && pages.has('/lien-he'), `pages: ${pages.size}`);
  for (const [route, html] of pages) {
    const footer = parse(html).querySelector('footer');
    if (!footer) continue;
    assert.deepEqual(listed(footer), want, `${route}: footer workshops`);
    assert.match(squash(footer.querySelector('[data-workshops] h2')?.text ?? ''), /^Xưởng$/u, `${route}: footer heading`);
  }
  assert.ok([...pages.values()].filter((h) => parse(h).querySelector('footer')).length >= 35, 'positive control: footers read');
});

test('/lien-he/ has a workshop section with both workshops, called xưởng, never showroom', async () => {
  const root = parse((await builtPages()).get('/lien-he') ?? '');
  const section = root.querySelector('section#xuong');
  assert.ok(section, '/lien-he: section#xuong');
  assert.deepEqual(listed(section), want);
  assert.match(squash(section.querySelector('h2')?.text ?? ''), /Xưởng/u);
  assert.ok(root.querySelector('a[href="#xuong"]'), '/lien-he: the top card links the workshop section');
  assert.doesNotMatch(root.querySelector('main').text, /showroom|phòng trưng bày|Văn phòng và kho/iu);
});

test('the build never carries the other phone number and links only the two workshop maps', async () => {
  const files = [...textFiles(STATIC).map(({ file, text }) => ({ where: file, text })), ...[...await builtPages()].map(([route, html]) => ({ where: route, text: html }))];
  assert.ok(files.some((f) => f.where === '/lien-he' && f.text.includes(HOTLINE)), 'positive control: rendered /lien-he shows the hotline');
  assert.ok(files.filter((f) => f.text.includes(HOTLINE)).length >= 35, 'positive control: the hotline is on every page');
  assert.deepEqual(files.flatMap((f) => findForbiddenPhone(f.text).map((m) => `${f.where}: ${m}`)), []);
  const maps = files.flatMap((f) => mapUrls(f.text).map((url) => ({ where: f.where, url })));
  assert.deepEqual(maps.filter((m) => !ALLOWED_MAP_URLS.includes(m.url)), [], 'only the two workshop map links');
  assert.deepEqual([...new Set(maps.map((m) => m.url))].sort(), [...ALLOWED_MAP_URLS].sort());
});
