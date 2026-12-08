// Run: pnpm test
// The image-loading checker used on the build (tests/helpers/lcp-image-report.mjs), on hand-written
// pages: a correct page passes, and each rule reports the image that breaks it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lcpImageReport } from './helpers/lcp-image-report.mjs';

const POS = 'https://content.pancake.vn/2-25/2025/3/11/a.jpg';
const SRCSET = 'https://content.pancake.vn/2-25/s320x640/2025/3/11/a.jpg 320w, https://content.pancake.vn/2-25/s640x1280/2025/3/11/a.jpg 640w';
const PRECONNECT = '<link rel="preconnect" href="https://content.pancake.vn"><link rel="dns-prefetch" href="https://content.pancake.vn">';
const STYLESHEET = '<link rel="stylesheet" href="/a.css">';
const hero = (extra = '') => `<img src="${POS}" srcset="${SRCSET}" sizes="100vw" width="600" height="720" loading="eager" fetchpriority="high" data-hero ${extra}>`;
const card = (extra = 'loading="lazy" decoding="async"') => `<img src="${POS}" srcset="${SRCSET}" sizes="50vw" width="480" height="600" ${extra}>`;
const page = (head, body) => `<!doctype html><html><head>${head}</head><body><main>${body}</main></body></html>`;

test('a page with a high-priority hero, lazy cards and an early preconnect passes', () => {
  const { images, problems } = lcpImageReport(page(PRECONNECT + STYLESHEET, hero() + card()), { lcp: 'img[data-hero]' });
  assert.equal(images, 2);
  assert.deepEqual(problems, []);
});

test('a text-LCP page with only lazy images and no POS preconnect passes', () => {
  assert.deepEqual(lcpImageReport(page(STYLESHEET, '<h1>x</h1>' + card()), { lcp: null }).problems, []);
});

test('the largest-paint photo must be present, high priority and eager', () => {
  assert.match(lcpImageReport(page(PRECONNECT, card()), { lcp: 'img[data-hero]' }).problems.join('\n'), /no largest-paint image/);
  const lazyHero = hero().replace('loading="eager"', 'loading="lazy"');
  assert.match(lcpImageReport(page(PRECONNECT, lazyHero), { lcp: 'img[data-hero]' }).problems.join('\n'), /loading="lazy", want "eager"/);
  const lowHero = hero().replace(' fetchpriority="high"', '');
  assert.match(lcpImageReport(page(PRECONNECT, lowHero), { lcp: 'img[data-hero]' }).problems.join('\n'), /fetchpriority="high" on 0 image/);
});

test('fetchpriority="high" is reported on any other image', () => {
  const twoHigh = page(PRECONNECT, hero() + card('loading="lazy" decoding="async" fetchpriority="high"'));
  assert.match(lcpImageReport(twoHigh, { lcp: 'img[data-hero]' }).problems.join('\n'), /fetchpriority="high" on 2 image/);
  assert.match(lcpImageReport(page('', card('loading="lazy" decoding="async" fetchpriority="high"')), { lcp: null }).problems.join('\n'), /largest paint is text/);
});

test('other images must be lazy and decode asynchronously', () => {
  const problems = lcpImageReport(page('', card('loading="eager"')), { lcp: null }).problems.join('\n');
  assert.match(problems, /is not loading="lazy"/);
  assert.match(problems, /is not decoding="async"/);
});

test('every image needs a positive width and height', () => {
  const unsized = `<img src="/x.png" loading="lazy" decoding="async" width="0">`;
  const problems = lcpImageReport(page('', unsized), { lcp: null }).problems.join('\n');
  assert.match(problems, /no positive width/);
  assert.match(problems, /no positive height/);
});

test('a POS photo needs a resized srcset with matching descriptors and sizes', () => {
  const noSrcset = `<img src="${POS}" width="1" height="1" loading="lazy" decoding="async">`;
  assert.match(lcpImageReport(page('', noSrcset), { lcp: null }).problems.join('\n'), /without srcset/);
  const wrong = `<img src="${POS}" srcset="${POS} 320w" sizes="50vw" width="1" height="1" loading="lazy" decoding="async">`;
  assert.match(lcpImageReport(page('', wrong), { lcp: null }).problems.join('\n'), /not a resized POS URL/);
  const mismatch = `<img src="${POS}" srcset="https://content.pancake.vn/2-25/s320x640/a.jpg 640w" sizes="50vw" width="1" height="1" loading="lazy" decoding="async">`;
  assert.match(lcpImageReport(page('', mismatch), { lcp: null }).problems.join('\n'), /not a resized POS URL/);
  const noSizes = `<img src="${POS}" srcset="${SRCSET}" width="1" height="1" loading="lazy" decoding="async">`;
  assert.match(lcpImageReport(page('', noSizes), { lcp: null }).problems.join('\n'), /no sizes/);
});

test('the POS preconnect is required early on a POS-photo LCP page and refused elsewhere', () => {
  assert.match(lcpImageReport(page(STYLESHEET, hero()), { lcp: 'img[data-hero]' }).problems.join('\n'), /no <link rel="preconnect"/);
  assert.match(lcpImageReport(page(STYLESHEET + PRECONNECT, hero()), { lcp: 'img[data-hero]' }).problems.join('\n'), /after the first stylesheet/);
  assert.match(lcpImageReport(page(PRECONNECT, card()), { lcp: null }).problems.join('\n'), /POS preconnect on a page/);
});
