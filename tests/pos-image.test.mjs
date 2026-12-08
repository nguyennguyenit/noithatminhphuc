// Run: pnpm test
// Responsive POS photo URLs (src/lib/catalog/pos-image.ts): the resize segment goes right after the
// first path segment, the box height is twice the width, and anything that is not a plain POS
// photo URL gets no srcset (it keeps its src alone).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addAttribute } from 'astro/runtime/server/index.js';
import { parse } from 'node-html-parser';
import { isPosImageUrl } from '../src/lib/catalog/guard.ts';
import { POS_IMAGE_ORIGIN, POS_IMAGE_WIDTHS, posImageAtWidth, posImageSrcset } from '../src/lib/catalog/pos-image.ts';

/**
 * URLs a browser would pick from a srcset, following the HTML "parse a srcset attribute" steps:
 * a URL runs to ASCII whitespace, trailing commas on it separate candidates, otherwise descriptors
 * run to the next comma.
 */
function srcsetCandidates(srcset) {
  const out = [];
  let i = 0;
  const ws = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\f' || c === '\r';
  while (i < srcset.length) {
    while (i < srcset.length && (ws(srcset[i]) || srcset[i] === ',')) i++;
    if (i >= srcset.length) break;
    const start = i;
    while (i < srcset.length && !ws(srcset[i])) i++;
    let url = srcset.slice(start, i);
    if (url.endsWith(',')) {
      url = url.replace(/,+$/, '');
    } else {
      let paren = 0;
      while (i < srcset.length) {
        const c = srcset[i++];
        if (c === '(') paren++;
        else if (c === ')' && paren) paren--;
        else if (c === ',' && !paren) break;
      }
    }
    if (url) out.push(url);
  }
  return out;
}

const PHOTO = 'https://content.pancake.vn/2-25/2025/3/11/f01eceee61ddf5ba5fd67964f4d44ac9cecb0b9c.jpg';

test('the POS image origin is the CDN host, for preconnect', () => {
  assert.equal(POS_IMAGE_ORIGIN, 'https://content.pancake.vn');
});

test('posImageAtWidth inserts s<W>x<2W> after the first path segment', () => {
  assert.equal(
    posImageAtWidth(PHOTO, 480),
    'https://content.pancake.vn/2-25/s480x960/2025/3/11/f01eceee61ddf5ba5fd67964f4d44ac9cecb0b9c.jpg',
  );
  assert.equal(
    posImageAtWidth('https://content.pancake.vn/2-2607/2026/7/14/e9e1482de253524821a0bff150956ae4c4efada2.png', 320),
    'https://content.pancake.vn/2-2607/s320x640/2026/7/14/e9e1482de253524821a0bff150956ae4c4efada2.png',
  );
});

test('posImageAtWidth rejects a width that is not a positive integer', () => {
  for (const width of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => posImageAtWidth(PHOTO, width), RangeError, String(width));
  }
});

test('posImageSrcset lists every default width with a matching w descriptor', () => {
  const srcset = posImageSrcset(PHOTO);
  const candidates = srcset.split(', ').map((c) => c.split(' '));
  assert.deepEqual(candidates.map(([, d]) => d), POS_IMAGE_WIDTHS.map((w) => `${w}w`));
  for (const [url, descriptor] of candidates) {
    const w = Number.parseInt(descriptor, 10);
    assert.equal(url, posImageAtWidth(PHOTO, w));
  }
});

test('posImageSrcset leaves non-POS or oddly shaped URLs without a srcset', () => {
  for (const url of [
    undefined,
    '',
    '/images/logo.png',
    'https://example.com/2-25/2025/a.jpg',
    'http://content.pancake.vn/2-25/2025/a.jpg',
    'https://content.pancake.vn/a.jpg',
    'https://content.pancake.vn/2-25/',
    'https://content.pancake.vn//2025/a.jpg',
    'https://content.pancake.vn/2-25/2025/a.jpg?w=1',
    'https://content.pancake.vn/2-25/2025/a.jpg#x',
  ]) {
    assert.equal(posImageSrcset(url), undefined, String(url));
  }
  assert.equal(posImageSrcset(PHOTO, []), undefined);
});

// PR #86 review (Hoa Tiên, R3): a comma or whitespace inside the POS URL splits the srcset into a
// second candidate on another host. Only a URL that is, once parsed, one plain POS photo may get a
// srcset. Regression: red on a910413, where the prefix check let these through.
const GTM = 'https://www.googletagmanager.com/pixel.png';
const SRCSET_INJECTIONS = [
  [`space + descriptor + comma`, `${PHOTO} 320w, ${GTM}`],
  [`comma without space`, `${PHOTO},${GTM}`],
  [`comma + space`, `${PHOTO}, ${GTM}`],
  [`trailing comma`, `${PHOTO},`],
  [`space inside path`, 'https://content.pancake.vn/2-25/2025/3/11/a b.jpg'],
  [`tab`, `${PHOTO}\t`],
  [`newline`, `${PHOTO}\n,${GTM}`],
  [`leading space`, ` ${PHOTO}`],
  [`NBSP`, 'https://content.pancake.vn/2-25/2025/3/11/a\u00a0b.jpg'],
  [`control char`, `${PHOTO}\u001e`],
  [`DEL`, `${PHOTO}\u007f`],
];

test('posImageSrcset gives no srcset to a POS URL carrying srcset-breaking or control characters', () => {
  for (const [name, url] of SRCSET_INJECTIONS) {
    assert.equal(posImageSrcset(url, [640]), undefined, name);
    assert.equal(posImageAtWidth(url, 640), null, name);
  }
});

test('posImageSrcset gives no srcset to a URL that is not one plain POS photo once parsed', () => {
  for (const url of [
    'https://content.pancake.vn./2-25/2025/3/11/a.jpg',
    'https://content.pancake.vn:443/2-25/2025/3/11/a.jpg',
    'https://content.pancake.vn/2-25//2025/a.jpg',
    'https://content.pancake.vn/2-25/../2025/a.jpg',
    'https://content.pancake.vn/2-25/%2e%2e/a.jpg',
    'https://content.pancake.vn\\2-25/2025/a.jpg',
  ]) {
    assert.equal(posImageSrcset(url, [640]), undefined, JSON.stringify(url));
  }
});

test('every srcset candidate stays on the POS CDN, for real snapshot photos and hostile inputs', async () => {
  const snapshot = JSON.parse(readFileSync(new URL('../src/data/catalog-snapshot.json', import.meta.url), 'utf8'));
  const real = snapshot.variations.flatMap((v) => v.images);
  assert.ok(real.length >= 30, `snapshot has ${real.length} images`);
  for (const url of real) {
    const srcset = posImageSrcset(url);
    assert.ok(srcset, `real POS photo lost its srcset: ${url}`);
    assert.deepEqual(srcsetCandidates(srcset).map((c) => new URL(c).origin), POS_IMAGE_WIDTHS.map(() => 'https://content.pancake.vn'), url);
  }
  for (const [, url] of SRCSET_INJECTIONS) {
    const srcset = posImageSrcset(url, [320, 640]);
    if (srcset === undefined) continue;
    for (const candidate of srcsetCandidates(srcset)) {
      assert.equal(new URL(candidate).origin, 'https://content.pancake.vn', `${JSON.stringify(url)} -> ${srcset}`);
    }
  }
});


// PR #86 review, round 2 (Hoa Tiên, R3): named HTML entities (&comma;, &Tab;, &sol;) pass
// isPosImageUrl because SAFE_PATH_SEGMENT still allows & and ;. Astro 5.16.6 addAttribute
// does not escape & in an http(s) attribute, so the browser decodes the entities before
// parsing srcset and a second candidate can land off the POS CDN.
// Regression: red on 6b8f7ac, where those URLs still got a srcset.
const TIEN_ENTITY_URL =
  `${PHOTO}&Tab;320w&comma;&Tab;https:&sol;&sol;www.googletagmanager.com&sol;pixel.png`;
const NAMED_ENTITY_URLS = [
  ['&comma;', `${PHOTO}&comma;&Tab;https:&sol;&sol;www.googletagmanager.com&sol;pixel.png`],
  ['&Tab;', `${PHOTO}&Tab;320w&comma;&Tab;https:&sol;&sol;www.googletagmanager.com&sol;pixel.png`],
  ['&sol;', `${PHOTO}&sol;x.png`],
  ['Tiên R3 (Tab + comma + sol)', TIEN_ENTITY_URL],
];

/** Render a srcset the way Astro writes the attribute, then read it back through an HTML parser (entities decoded). */
function srcsetAfterAstroRender(srcset) {
  const html = `<img${String(addAttribute(srcset, 'srcset'))}>`;
  const parsed = parse(html).querySelector('img')?.getAttribute('srcset');
  assert.equal(typeof parsed, 'string', `Astro render produced no srcset attribute from ${srcset}`);
  return parsed;
}

test('posImageSrcset rejects a POS URL carrying named HTML entities, and a rendered srcset has no off-CDN candidate', () => {
  for (const [name, url] of NAMED_ENTITY_URLS) {
    const srcset = posImageSrcset(url, [320, 640]);
    if (srcset !== undefined) {
      const origins = srcsetCandidates(srcsetAfterAstroRender(srcset)).map((c) => new URL(c).origin);
      assert.deepEqual(origins.filter((o) => o !== POS_IMAGE_ORIGIN), [], `${name}: ${origins.join(' ')}`);
    }
    assert.equal(isPosImageUrl(url), false, name);
    assert.equal(srcset, undefined, name);
    assert.equal(posImageAtWidth(url, 640), null, name);
  }
});
