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
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
export const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1));
    return ENTITIES[e.toLowerCase()] ?? m;
  });
const lower = (s) => s.toLocaleLowerCase('vi');

const parseAttrs = (tag) => {
  const attrs = {};
  for (const m of tag.matchAll(/([^\s=<>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
};

/** Inner HTML of the single <main>, or null when there is not exactly one. */
export const mainHtml = (html) => {
  const m = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i);
  return m ? m[1] : null;
};
export const headHtml = (html) => html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
const ARTICLE = /<article\b[^>]*>([\s\S]*)<\/article>/i;

/** Visible text of an HTML fragment: inline tags vanish, other tags become line breaks. */
const toText = (fragment) => {
  let s = fragment
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|svg|template)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(?:a|span|strong|b|em|i|u|small|mark|abbr)\b[^>]*>/gi, '')
    .replace(/<[^>]*>/g, '\n');
  s = decode(s).normalize('NFC').replace(/[\u200b-\u200d\ufeff\u00ad]/g, '');
  return s
    .split('\n')
    .map((line) => line.replace(/[\s\u00a0]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
};

/** Text units: lines, further cut after . ! ? (never at a dash or a colon). */
const toUnits = (text) =>
  text
    .split('\n')
    .flatMap((line) => line.split(/(?<=[.!?])\s+/u))
    .map((u) => u.trim())
    .filter((u) => /[\p{L}\p{N}]/u.test(u));

export const metaTags = (head) => [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => parseAttrs(m[0]));
export const metaContent = (metas, key) =>
  metas.filter((m) => m.name === key || m.property === key).map((m) => m.content);
const titleTags = (head) => [...head.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map((m) => decode(m[1]).trim());
/** The single meta description of a page (undefined when absent). */
export const descriptionOf = (html) => metaContent(metaTags(headHtml(html)), 'description')[0];

const LD_JSON = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi;
// JSON-LD keywords (@context, @type, @id) hold vocabulary terms and addresses, not copy.
const LD_KEYWORDS = new Set(['@context', '@type', '@id']);
const jsonStrings = (v) =>
  typeof v === 'string' ? [v]
    : Array.isArray(v) ? v.flatMap(jsonStrings)
      : v && typeof v === 'object' ? Object.entries(v).filter(([k]) => !LD_KEYWORDS.has(k)).flatMap(([, x]) => jsonStrings(x))
        : [];

// ---------------------------------------------------------------- content checker
/**
 * Text units of a page: the <article> (cut at block tags and <br>, so at li, p, h1–h6; then at
 * . ! ?; source line breaks are plain whitespace), and the title/description metas and every
 * JSON-LD string (cut at line breaks and . ! ?). JSON-LD strings that are a bare URL are
 * addresses, not copy (a breadcrumb item URL holds the slug).
 */
export function contentUnits(html) {
  const article = (mainHtml(html) ?? '').match(ARTICLE)?.[1] ?? '';
  const head = headHtml(html);
  const metas = metaTags(head);
  const headTexts = [
    ...titleTags(head),
    ...['title', 'description', 'og:title', 'og:description', 'twitter:title', 'twitter:description'].flatMap((k) => metaContent(metas, k)),
  ];
  const ld = [...html.matchAll(LD_JSON)].flatMap((m) => jsonStrings(JSON.parse(m[1]))).filter((s) => !/^https?:\/\/\S+$/.test(s.trim()));
  return {
    article: toUnits(toText(article.replace(/\s+/g, ' '))),
    other: [...headTexts, ...ld].flatMap((s) => toUnits(s.normalize('NFC'))),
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
/** Sorted, unique list of structural criterion codes the HTML of the page at `route` violates. */
export function checkStructure(html, route) {
  const canonical = canonicalOf(route);
  const v = new Set();
  const main = mainHtml(html);
  const head = headHtml(html);
  const metas = metaTags(head);
  const titles = titleTags(head);
  const title = titles[0] ?? '';
  const descriptions = metaContent(metas, 'description');
  const same = (k, want) => metaContent(metas, k).length === 1 && metaContent(metas, k)[0] === want;

  // D1: Vietnamese text intact.
  if (!/<html\b[^>]*\blang="vi"/i.test(html) || !metas.some((m) => lower(m.charset ?? '') === 'utf-8')) v.add('D1');
  const headText = [title, ...['description', 'og:title', 'og:description', 'twitter:title', 'twitter:description']
    .flatMap((k) => metaContent(metas, k))];
  for (const s of [main ?? '', ...headText]) {
    if (s.includes('\ufffd') || s !== s.normalize('NFC')) v.add('D1');
  }

  // D2: layout skeleton (Header before <main>, Footer after) and H1.
  const mains = html.match(/<main[\s>]/gi) || [];
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
  const headers = [...html.matchAll(/<header[\s>]/gi)];
  const footers = [...html.matchAll(/<footer[\s>]/gi)];
  const mainOpen = html.search(/<main[\s>]/i);
  const mainClose = html.search(/<\/main>/i);
  if (
    mains.length !== 1 || h1s.length !== 1 ||
    !(h1s[0].index > mainOpen && h1s[0].index < mainClose) ||
    lower(toText(h1s[0][1])) !== lower(route.name) ||
    headers.length !== 1 || headers[0].index > mainOpen ||
    footers.length !== 1 || footers[0].index < mainClose
  ) v.add('D2');

  // D3: title formula from BaseLayout.
  if (titles.length !== 1 || lower(title) !== lower(route.name + SITE_NAME_SUFFIX)) v.add('D3');

  // D4: one page-specific description (its wording: checkContent).
  if (descriptions.length !== 1 || descriptions[0].trim() === '' || descriptions[0] === LAYOUT_DEFAULT_DESCRIPTION) v.add('D4');

  // D6: canonical.
  const canon = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => parseAttrs(m[0]))
    .filter((l) => lower(l.rel ?? '') === 'canonical');
  if (canon.length !== 1 || canon[0].href !== canonical ||
      !same('og:url', canonical) || !same('twitter:url', canonical)) v.add('D6');

  // D7: indexable.
  if (metas.some((m) => ['robots', 'googlebot', 'bingbot'].includes(lower(m.name ?? '')) && /noindex|none/i.test(m.content ?? '')) ||
      metas.some((m) => lower(m['http-equiv'] ?? '') === 'refresh')) v.add('D7');

  // D8: no structured data that could carry invented terms.
  if (STRUCTURED_DATA.some((s) => html.includes(s))) v.add('D8');

  if (main === null) return [...v, 'A1'].sort();

  // A1: <main> holds one <article> and no text outside it (the copy is read from the article).
  if ((main.match(/<article[\s>]/gi) || []).length !== 1 || /[\p{L}\p{N}]/u.test(toText(main.replace(ARTICLE, '')))) v.add('A1');

  const text = toText(main);
  const units = toUnits(text);
  // N5: one Zalo line linking the Zalo number; the phone number appears only inside it.
  const zaloUnits = units.filter((u) => /zalo/iu.test(u));
  if (zaloUnits.length !== 1 || countPhone(text) !== 1 || countPhone(zaloUnits[0]) !== 1 ||
      !main.includes(`href="https://zalo.me/${ZALO}"`)) v.add('N5');
  // N6: links in main.
  for (const m of main.matchAll(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    if (!ALLOWED_HREFS.has(decode(m[1] ?? m[2] ?? m[3]))) v.add('N6');
  }
  // N7: no text outside what toText sees.
  if (/<(?:img|picture|video|iframe|object|embed|canvas|form|input|script|style)[\s>/]/i.test(main)) v.add('N7');
  for (const m of main.matchAll(/\s(alt|title|aria-label|aria-description|placeholder|value|content)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    if ((m[2] ?? m[3] ?? m[4]).trim() !== '') v.add('N7');
  }

  return [...v].sort();
}

// ---------------------------------------------------------------- sitemap checker
/** Every <loc> directly inside a <parent> element (url or sitemap) of a sitemap file. */
export const locs = (xml, parent) =>
  [...xml.matchAll(new RegExp(`<${parent}>[\\s\\S]*?<loc>([\\s\\S]*?)</loc>`, 'g'))].map((m) => decode(m[1].trim()));

/** S2: the route's canonical appears exactly once among the <url><loc> entries of the given sitemap files. */
export const checkSitemap = (urlsetXmls, route) =>
  urlsetXmls.flatMap((xml) => locs(xml, 'url')).filter((l) => l === canonicalOf(route)).length === 1 ? [] : ['S2'];

/** S3: robots.txt lines that disallow the route (empty = crawlable). */
export const robotsBlocking = (robotsTxt, route) =>
  robotsTxt.split('\n').filter((line) => {
    const m = line.match(/^\s*Disallow:\s*(\S*)/i);
    return m && m[1] && route.path.startsWith(m[1]);
  });
