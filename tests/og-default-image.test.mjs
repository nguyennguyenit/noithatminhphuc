// The default link-preview image (src/config/site.ts `shopPhoto`): the file in public/ is a JPEG
// of exactly the size the layout writes as og:image:width / og:image:height, and small enough
// for link-preview crawlers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const SITE_TS = readFileSync(new URL('../src/config/site.ts', import.meta.url), 'utf8');

/** The shopPhoto literal of site.ts: src, width, height, alt. */
function shopPhoto() {
  const block = SITE_TS.match(/export const shopPhoto = \{([\s\S]*?)\} as const;/);
  assert.ok(block, 'site.ts exports shopPhoto as a literal');
  const field = (name) => block[1].match(new RegExp(`${name}: ('([^']*)'|(\\d+))`))?.slice(2).find((v) => v !== undefined);
  return { src: field('src'), width: Number(field('width')), height: Number(field('height')), alt: field('alt') };
}

/** Width and height from the first SOF marker of a baseline or progressive JPEG. */
function jpegSize(buf) {
  assert.ok(buf[0] === 0xff && buf[1] === 0xd8, 'starts with the JPEG SOI marker');
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) throw new Error(`no marker at byte ${i}`);
    const marker = buf[i + 1];
    const length = buf.readUInt16BE(i + 2);
    // SOF0..SOF15, except DHT (C4), JPG (C8) and DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + length;
  }
  throw new Error('no SOF marker');
}

test('shopPhoto is a 1200×630 JPEG in public/images, under 200 KB, with an alt text', () => {
  const photo = shopPhoto();
  assert.equal(photo.src, '/images/og-default.jpg');
  assert.deepEqual({ width: photo.width, height: photo.height }, { width: 1200, height: 630 });
  assert.ok(photo.alt && photo.alt.length > 10, 'alt describes the photo');

  const file = new URL(`../public${photo.src}`, import.meta.url);
  assert.deepEqual(jpegSize(readFileSync(file)), { width: photo.width, height: photo.height });
  assert.ok(statSync(file).size < 200 * 1024, `${photo.src} is ${statSync(file).size} bytes`);
});

test('jpegSize: negative control on a PNG', () => {
  assert.throws(() => jpegSize(readFileSync(new URL('../public/images/logo.png', import.meta.url))), /SOI/);
});
