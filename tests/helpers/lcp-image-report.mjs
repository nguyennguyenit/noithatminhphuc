// Checks how a built page loads its images, against the page's largest paint measured on
// production (plans/reports/261207-cwv-baseline.md): the home hero photo and the main product
// photo are the largest paint of their pages; on the catalog and category pages it is the h1 text.
//
//   - the largest-paint photo (when the page has one): fetchpriority="high", loading="eager",
//     and the only image with fetchpriority="high"; the page preconnects to the POS image origin
//     (with a dns-prefetch fallback) before its first stylesheet;
//   - a page whose largest paint is text: no image with fetchpriority="high", no POS preconnect;
//   - every other image: loading="lazy" and decoding="async";
//   - every image: positive width and height (the box is reserved before the photo arrives);
//   - every POS photo: a srcset of resized POS URLs (s<W>x<H> after the first path segment, one
//     `<W>w` descriptor each) and a sizes attribute.
// Used by tests/dist/dist-lcp-images.test.mjs on the build and by tests/lcp-image-report.test.mjs
// on hand-written pages.
import { parse } from 'node-html-parser';

export const POS_ORIGIN = 'https://content.pancake.vn';
const RESIZED = /^https:\/\/content\.pancake\.vn\/[^/]+\/s(\d+)x\d+\/\S+$/;

const describe = (img) => `<img src=${JSON.stringify(img.getAttribute('src') ?? '')}>`;

function srcsetProblems(img) {
  const srcset = img.getAttribute('srcset');
  if (!srcset) return [`${describe(img)} is a POS photo without srcset`];
  const problems = [];
  for (const candidate of srcset.split(',').map((c) => c.trim())) {
    const [url, descriptor, ...extra] = candidate.split(/\s+/);
    const m = RESIZED.exec(url ?? '');
    if (!m || extra.length || descriptor !== `${m[1]}w`) problems.push(`${describe(img)} srcset candidate ${JSON.stringify(candidate)} is not a resized POS URL with a matching w descriptor`);
  }
  if (!img.getAttribute('sizes')) problems.push(`${describe(img)} has srcset but no sizes`);
  return problems;
}

/**
 * @param {string} html  a whole page
 * @param {{ lcp: string | null }} expected  CSS selector of the largest-paint image, or null when
 *   the largest paint of the page is text
 * @returns {{ images: number, problems: string[] }}
 */
export function lcpImageReport(html, { lcp }) {
  const root = parse(html);
  const problems = [];
  const images = root.querySelectorAll('img');
  const lcpImage = lcp ? root.querySelector(lcp) : null;
  if (lcp && !lcpImage) problems.push(`no largest-paint image ${lcp}`);
  if (lcpImage && lcpImage.tagName !== 'IMG') problems.push(`${lcp} is a <${lcpImage.tagName.toLowerCase()}>, not an <img>`);

  const high = images.filter((img) => img.getAttribute('fetchpriority') === 'high');
  if (lcpImage) {
    if (high.length !== 1 || high[0] !== lcpImage) problems.push(`fetchpriority="high" on ${high.length} image(s); want it on ${lcp} only`);
    if (lcpImage.getAttribute('loading') !== 'eager') problems.push(`${lcp} loading=${JSON.stringify(lcpImage.getAttribute('loading') ?? null)}, want "eager"`);
  } else if (high.length) {
    problems.push(`fetchpriority="high" on ${high.length} image(s) of a page whose largest paint is text`);
  }

  for (const img of images) {
    if (img !== lcpImage) {
      if (img.getAttribute('loading') !== 'lazy') problems.push(`${describe(img)} is not loading="lazy"`);
      if (img.getAttribute('decoding') !== 'async') problems.push(`${describe(img)} is not decoding="async"`);
    }
    for (const dim of ['width', 'height']) {
      const value = Number(img.getAttribute(dim));
      if (!Number.isInteger(value) || value <= 0) problems.push(`${describe(img)} has no positive ${dim}`);
    }
    if ((img.getAttribute('src') ?? '').startsWith(`${POS_ORIGIN}/`)) problems.push(...srcsetProblems(img));
  }

  const head = root.querySelector('head');
  const links = head ? head.querySelectorAll('link') : [];
  const at = (rel) => links.findIndex((l) => l.getAttribute('rel') === rel && l.getAttribute('href') === POS_ORIGIN);
  const preconnect = at('preconnect');
  const firstStylesheet = links.findIndex((l) => l.getAttribute('rel') === 'stylesheet');
  const lcpIsPos = (lcpImage?.getAttribute('src') ?? '').startsWith(`${POS_ORIGIN}/`);
  if (lcpIsPos) {
    if (preconnect < 0) problems.push(`no <link rel="preconnect" href="${POS_ORIGIN}">`);
    else if (firstStylesheet >= 0 && preconnect > firstStylesheet) problems.push('the POS preconnect comes after the first stylesheet');
    if (at('dns-prefetch') < 0) problems.push(`no <link rel="dns-prefetch" href="${POS_ORIGIN}">`);
  } else if (preconnect >= 0 || at('dns-prefetch') >= 0) {
    problems.push('POS preconnect on a page whose largest paint is not a POS photo');
  }
  return { images: images.length, problems };
}
