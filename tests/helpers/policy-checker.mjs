// Checkers for the static policy pages (routes: tests/helpers/policy-routes.mjs). Pure functions
// over HTML strings: tests/dist/dist-policy.test.mjs runs them on the built pages present in
// dist/, tests/policy-guard.test.mjs runs them on fixture pages changed in memory (mutations).
//
// Content: a closed allowlist. Every text unit a visitor or crawler reads on a policy page (the
// <article>, the title/description metas incl. og/twitter, every JSON-LD string) must equal, after
// normalization, either an allowlist sentence of tests/fixtures/policy-allowed-sentences.txt allowed
// on that route (route.allowed: its required route.sentences plus the sentences shared by every
// route, facts the owner confirmed), or one of the route's structural
// strings (structuralStrings()). Any other unit fails, whatever its topic: nothing reads meaning,
// looks for keywords or detects negation. Structure (layout, title, canonical, indexing, sitemap,
// Zalo link) is checked separately.

import { POLICY_ALLOWED_SENTENCES, normalizeSentence } from './fabricated-content.mjs';
import { isJsonLdType, jsonLdStrings } from './json-ld-copy.mjs';
import { attrOf, findElements, nodeUnits, parseHtmlDocument, parseHtmlFragment, plainUnits, textContent } from './sentence-units.mjs';
import { POLICY_ROUTES, SITE_NAME_SUFFIX, ZALO, structuralStrings } from './policy-routes.mjs';
import { SITE } from '../dist/dist-helpers.mjs';

export const LAYOUT_DEFAULT_DESCRIPTION =
  'Nội thất phong cách Bắc Âu - Chất lượng cao, giá tốt. Giao hàng miễn phí toàn quốc.';

/** Absolute canonical URL of a policy route. */
export const canonicalOf = (route) => `${SITE}${route.path}`;

const allowedOn = new Map(Object.values(POLICY_ROUTES).map((r) => [r, new Set(r.allowed.map(normalizeSentence))]));
const structural = new Map(Object.values(POLICY_ROUTES).map((r) => [r, new Set(structuralStrings(r).map(normalizeSentence))]));
export const ALLOWED = new Set(POLICY_ALLOWED_SENTENCES.map(normalizeSentence));

const STRUCTURED_DATA = [
  'MerchantReturnPolicy', 'hasMerchantReturnPolicy', 'OfferShippingDetails', 'shippingDetails',
  'shippingRate', 'deliveryTime', 'WarrantyPromise', 'FAQPage',
];
const ALLOWED_HREFS = new Set(['/', `https://zalo.me/${ZALO}`, `tel:${ZALO}`]);
const PHONE = /(?<![\p{L}\p{N}])0799[ .]?169[ .]?486(?![\p{L}\p{N}])/gu;
const countPhone = (s) => (s.match(PHONE) || []).length;

// ---------------------------------------------------------------- HTML helpers
// Everything is read from the parse5 tree (tests/helpers/sentence-units.mjs): elements, their order,
// attribute values and character references come from the parser, never from regexes over the page.
const lower = (s) => s.toLocaleLowerCase('vi');

/** Inner HTML of the single <main> by regex, or null. For the mutation tests only; the checkers read the tree. */
export const mainHtml = (html) => {
  const m = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i);
  return m ? m[1] : null;
};

/** parse5 reading of a page: the document, its <head>, its <main> elements, its metas as attribute maps. */
function readPage(html) {
  const doc = parseHtmlDocument(html);
  const head = findElements(doc, 'head')[0];
  const attrMap = (el) => Object.fromEntries(el.attrs.map((a) => [a.name, a.value]));
  return {
    doc,
    head,
    mains: findElements(doc, 'main'),
    metas: findElements(head, 'meta').map(attrMap),
    links: findElements(head, 'link').map(attrMap),
    titles: findElements(head, 'title').map((t) => textContent(t).trim()),
  };
}

/** Lower-cased name and property of a meta (a crawler reads them in any case). */
const metaKeys = (m) => [m.name, m.property].filter((k) => k !== undefined).map(lower);
export const metaContent = (metas, key) => metas.filter((m) => metaKeys(m).includes(key)).map((m) => m.content);
/** The single meta description of a page (undefined when absent). */
export const descriptionOf = (html) => metaContent(readPage(html).metas, 'description')[0];

const HEAD_COPY = ['title', 'description', 'og:title', 'og:description', 'twitter:title', 'twitter:description'];
/**
 * Metas whose content is not copy (layout, addresses, machine values), as the layout writes them
 * (tests/fixtures/policy-pages). Every other meta with a name or property is copy.
 */
const STRUCTURAL_META = new Set([
  'viewport', 'generator', 'robots', 'googlebot', 'bingbot', 'theme-color', 'format-detection',
  'og:type', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:type', 'og:locale',
  'twitter:card', 'twitter:url', 'twitter:image',
]);
const copyMetas = (metas) => metas.filter((m) => m.content !== undefined && metaKeys(m).some((k) => !STRUCTURAL_META.has(k)));
const ldScripts = (doc) => findElements(doc, (el) => el.tagName === 'script' && isJsonLdType(attrOf(el, 'type')));

/** `root` and every element under it, document order. */
const selfAndDescendants = (root) => [root, ...findElements(root, () => true)];

// ---------------------------------------------------------------- content checker
/**
 * Text units of a page: the <article> elements of the <main> (HTML rules of sentenceUnits: cut at block
 * elements and after . ! ? …; inline elements, <br>, line breaks, references and invisible characters
 * never cut), and, as plain text (plainUnits: nothing stripped or decoded), the <title>, every meta of
 * the <head> that is not structural (STRUCTURAL_META) and every JSON-LD string (jsonLdStrings).
 * JSON-LD strings that are a bare URL are addresses, not copy (a breadcrumb item URL holds the slug).
 */
export function contentUnits(html) {
  const { doc, mains, metas, titles } = readPage(html);
  const articles = mains[0] ? findElements(mains[0], 'article') : [];
  const headTexts = [...titles, ...copyMetas(metas).map((m) => m.content)];
  const ld = ldScripts(doc).flatMap((s) => jsonLdStrings(JSON.parse(textContent(s)))).filter((s) => !/^https?:\/\/\S+$/.test(s.trim()));
  return {
    article: articles.flatMap((a) => nodeUnits(a).text),
    other: [...headTexts, ...ld].flatMap(plainUnits),
  };
}

/**
 * Problems in the copy of a policy page at `route` (empty = passes): a text unit that is neither a
 * sentence allowed on the route (route.allowed) nor a structural string, or a required sentence of
 * the route (route.sentences) missing from the <article>. With `enforce: false` the allowlist
 * mechanism is switched off (only the presence of the required sentences is checked): the mutation
 * tests use it to show that the allowlist, not something else, turns each mutation red.
 */
export function checkContent(html, route, { enforce = true } = {}) {
  const { article, other } = contentUnits(html);
  const problems = [];
  if (enforce) {
    for (const unit of [...article, ...other]) {
      const n = normalizeSentence(unit);
      if (allowedOn.get(route).has(n) || structural.get(route).has(n)) continue;
      problems.push(ALLOWED.has(n) ? `câu allowlist nằm sai trang: "${unit}"` : `đơn vị không có trong allowlist: "${unit}"`);
    }
  }
  const articleNorm = new Set(article.map(normalizeSentence));
  for (const s of route.sentences) if (!articleNorm.has(normalizeSentence(s))) problems.push(`thiếu câu "${s}" trong <article>`);
  return problems;
}

// ---------------------------------------------------------------- structure checker
const N7_ELEMENTS = new Set(['img', 'picture', 'video', 'iframe', 'object', 'embed', 'canvas', 'form', 'input', 'script', 'style']);
const N7_ATTRIBUTES = new Set(['alt', 'title', 'aria-label', 'aria-description', 'placeholder', 'value', 'content']);

/** Sorted, unique list of structural criterion codes the HTML of the page at `route` violates. */
export function checkStructure(html, route) {
  const canonical = canonicalOf(route);
  const v = new Set();
  const page = readPage(html);
  const { doc, metas, titles, mains } = page;
  const main = mains[0];
  const title = titles[0] ?? '';
  const descriptions = metaContent(metas, 'description');
  const same = (k, want) => metaContent(metas, k).length === 1 && metaContent(metas, k)[0] === want;
  // Document order of every element, and "a is inside b".
  const order = new Map(findElements(doc, () => true).map((el, i) => [el, i]));
  const inside = (el, ancestor) => {
    for (let n = el.parentNode; n; n = n.parentNode) if (n === ancestor) return true;
    return false;
  };

  // D1: Vietnamese text intact: no U+FFFD in the decoded text of <main> (attribute values included) and
  // of the head copy, and that text written in NFC in the source. The NFC check reads the source as
  // written (sourceCodeLocation slices of <main>, the <title> and the head copy metas), not the decoded
  // text: a character reference that decodes to a combining sequence ("ki&ecirc;&#777;m") is not
  // penalized (the content guard reads it, NFC-normalized, as the sentence), a decomposed character
  // typed in the source is.
  if (attrOf(findElements(doc, 'html')[0], 'lang') !== 'vi' || !metas.some((m) => lower(m.charset ?? '') === 'utf-8')) v.add('D1');
  const headText = [title, ...HEAD_COPY.slice(1).flatMap((k) => metaContent(metas, k))];
  const mainText = main ? [textContent(main), ...selfAndDescendants(main).flatMap((el) => el.attrs.map((a) => a.value))] : [];
  if ([...mainText, ...headText].some((s) => s !== undefined && s.includes('\ufffd'))) v.add('D1');
  const headCopy = findElements(page.head, (el) => el.tagName === 'meta' &&
    metaKeys(Object.fromEntries(el.attrs.map((a) => [a.name, a.value]))).some((k) => HEAD_COPY.slice(1).includes(k)));
  const written = [main, findElements(page.head, 'title')[0], ...headCopy].filter((el) => el?.sourceCodeLocation)
    .map((el) => html.slice(el.sourceCodeLocation.startOffset, el.sourceCodeLocation.endOffset));
  if (written.some((s) => s !== s.normalize('NFC'))) v.add('D1');

  // D2: layout skeleton (Header before <main>, Footer after) and H1 inside <main>.
  const h1s = findElements(doc, 'h1');
  const headers = findElements(doc, 'header');
  const footers = findElements(doc, 'footer');
  if (
    mains.length !== 1 || h1s.length !== 1 || !inside(h1s[0], main) ||
    lower(nodeUnits(h1s[0]).text.join(' ')) !== lower(route.name) ||
    headers.length !== 1 || order.get(headers[0]) > order.get(main) || inside(headers[0], main) ||
    footers.length !== 1 || order.get(footers[0]) < order.get(main) || inside(footers[0], main)
  ) v.add('D2');

  // D3: title formula from BaseLayout.
  if (titles.length !== 1 || lower(title) !== lower(route.name + SITE_NAME_SUFFIX)) v.add('D3');

  // D4: one page-specific description (its wording: checkContent).
  if (descriptions.length !== 1 || (descriptions[0] ?? '').trim() === '' || descriptions[0] === LAYOUT_DEFAULT_DESCRIPTION) v.add('D4');

  // D6: canonical.
  const canon = page.links.filter((l) => lower(l.rel ?? '') === 'canonical');
  if (canon.length !== 1 || canon[0].href !== canonical ||
      !same('og:url', canonical) || !same('twitter:url', canonical)) v.add('D6');

  // D7: indexable.
  if (metas.some((m) => metaKeys(m).some((k) => ['robots', 'googlebot', 'bingbot'].includes(k)) && /noindex|none/i.test(m.content ?? '')) ||
      metas.some((m) => lower(m['http-equiv'] ?? '') === 'refresh')) v.add('D7');

  // D8: no structured data that could carry invented terms.
  if (STRUCTURED_DATA.some((s) => html.includes(s))) v.add('D8');

  if (!main) return [...v, 'A1'].sort();

  // A1: <main> holds one <article> and no text outside it (the copy is read from the article).
  const articles = findElements(main, 'article');
  if (articles.length !== 1 || nodeUnits(main, { omit: new Set(articles) }).text.length > 0) v.add('A1');

  const elements = selfAndDescendants(main);
  const units = nodeUnits(main).text;
  const text = units.join('\n');
  // N5: one Zalo line linking the Zalo number; the phone number appears only inside it.
  const zaloUnits = units.filter((u) => /zalo/iu.test(u));
  if (zaloUnits.length !== 1 || countPhone(text) !== 1 || countPhone(zaloUnits[0]) !== 1 ||
      !elements.some((el) => attrOf(el, 'href') === `https://zalo.me/${ZALO}`)) v.add('N5');
  // N6: links in main.
  for (const el of elements) {
    const href = attrOf(el, 'href');
    if (href !== undefined && !ALLOWED_HREFS.has(href)) v.add('N6');
  }
  // N7: no text outside what the article text units read: no embedded or form elements, no copy-carrying
  // attribute on any element of <main>, <main> and <article> themselves included.
  if (elements.some((el) => N7_ELEMENTS.has(el.tagName) || el.attrs.some((a) => N7_ATTRIBUTES.has(a.name) && a.value.trim() !== ''))) v.add('N7');

  return [...v].sort();
}

// ---------------------------------------------------------------- sitemap checker
/** The first <loc> inside each <parent> element (url or sitemap) of a sitemap file, text decoded by parse5. */
export const locs = (xml, parent) =>
  findElements(parseHtmlFragment(xml), parent).flatMap((p) => findElements(p, 'loc').slice(0, 1)).map((l) => textContent(l).trim());

/** S2: the route's canonical appears exactly once among the <url><loc> entries of the given sitemap files. */
export const checkSitemap = (urlsetXmls, route) =>
  urlsetXmls.flatMap((xml) => locs(xml, 'url')).filter((l) => l === canonicalOf(route)).length === 1 ? [] : ['S2'];

/** S3: robots.txt lines that disallow the route (empty = crawlable). */
export const robotsBlocking = (robotsTxt, route) =>
  robotsTxt.split('\n').filter((line) => {
    const m = line.match(/^\s*Disallow:\s*(\S*)/i);
    return m && m[1] && route.path.startsWith(m[1]);
  });
