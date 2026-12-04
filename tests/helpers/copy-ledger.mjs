// The visible-copy ledger: every distinct line of text the built pages show or say, one per line,
// sorted by code point. tests/dist/copy-ledger.test.mjs compares the ledger of the current build
// with the committed tests/copy-ledger.txt; `pnpm copy:accept` (scripts/copy-accept.mjs) rewrites
// that file. Both read the build through builtPages() in tests/dist/dist-helpers.mjs (the static
// pages and the on-demand ones rendered by the Worker), then call this module.
//
// What is a line:
// - Body text, grouped as it reads: an element with text of its own (a non-blank text node child)
//   is one line together with its inline descendants (a, span, strong, em, ...), so a sentence
//   beside a link in one <p> is read whole: "Có show room. Liên hệ". Any other child element (p,
//   li, div, h2, button, td, ...), and every child of an element without text of its own (a flex
//   column of links and spans), starts lines of its own. No prefix.
// - Every attribute of every element, a script, a stylesheet, a meta and a link included (the
//   technical keys and values of tests/helpers/copy-ledger-technical.mjs aside: a hook, a URL, a
//   keyword, a number, a state, svg geometry, the catalog marking, each with its reason), inside a
//   data-catalog element too, as `<name>: ` (`title-attr: ` for title): alt, aria-label,
//   placeholder, data-quote-product (the quote dialog's script shows it), any data-* (a script's
//   data-message too). `value` only where it is shown (valueIsShown): an input other than hidden,
//   checkbox, radio, an option of a datalist. A style attribute is CSS: the strings of its
//   declarations, as in a stylesheet, as `style: ` (a custom property shown by content: var()).
// - The head: `title: ` (the <title>), and every meta but the technical ones (META_NOT_COPY:
//   viewport, generator, robots, ...) as `meta description: `, `og:title: `, `twitter:card: `, ...
//   Any other text in the head is body text.
// - Every value of every JSON-LD block, `jsonld: <key path>: ` with the path from the block's
//   @type (`Product.offers.price`, `BreadcrumbList.itemListElement[].name`).
// - The strings of every script (`script: `) and every stylesheet's declarations (`css: `, font
//   names aside), inline or loaded from the site's own origin (tests/helpers/copy-ledger-strings.mjs):
//   what a script or a style may show is in its strings. Their code is not copy, nor are comments.
//   An asset URL is resolved against the page's URL (`url`): ./a.js, ../a.js, /a.js and the
//   page's own origin written out are the site's own.
// - noscript, template and svg text is body text: shown without JavaScript, when a script clones
//   the template, as a drawing or a tooltip.
// - A URL is left out by its key only: a URL attribute (href, src, ...), a URL meta (og:url,
//   og:image, twitter:image, ...) or JSON-LD key (url, image, logo, item, @id, sameAs, @context,
//   ...) holding one absolute URL (its origin depends on the build's site URL, a product URL on
//   the catalog). Anything else under a URL key is read, and a URL under any other key is read.
// Normalized: NFC, every run of whitespace (incl. no-break space) collapsed to one space, trimmed.
// A line whose value is nothing but placeholders says nothing and is dropped.
//
// Left out on purpose, by position, never by value:
// - An element marked data-catalog, with all the body text inside it (model names, prices, option
//   labels, model counts come from the catalog, src/data/catalog-snapshot.json and the model map),
//   so a price refresh never touches the ledger. Inside a line it becomes CATALOG_PLACEHOLDER
//   ("Hiển thị [catalog] mẫu"). Body text only: attributes inside it are read, and data-catalog on
//   the <title> or a meta hides nothing.
// - Copy built with marked values (src/lib/copy-text.ts) carries its template next to it: the
//   same text with CATALOG_PLACEHOLDER (or BUILD_YEAR_PLACEHOLDER, the footer's ©) where each
//   value sits. data-copy-template holds the template of the element's text, of a meta's content,
//   or of a JSON-LD block (the JSON with each marked value replaced); data-copy-template-<name> of
//   attribute <name> (alt, aria-label, data-quote-product, data-price, ...). The line is the
//   template when the text fits it (each placeholder standing for a non-empty value), otherwise the
//   text as it is: a sentence added beside a marked value never fits and shows. What a marked
//   value may hold (a model title, a price, a count, the year) is checked on the build by
//   tests/dist/copy-ledger.test.mjs through templateSlots().
import { parse } from 'node-html-parser';
import { attributePrefix, isUrl, isUrlJsonLdPath, isUrlMetaKey, metaPrefix } from './copy-ledger-technical.mjs';
import { cssStrings, scriptStrings } from './copy-ledger-strings.mjs';

export { TECHNICAL_ATTRIBUTES } from './copy-ledger-technical.mjs';
export const LEDGER_FILE = 'tests/copy-ledger.txt';
export const CATALOG_PLACEHOLDER = '[catalog]';
export const BUILD_YEAR_PLACEHOLDER = '[năm build]';
export const TEMPLATE_ATTR = 'data-copy-template';

// Elements whose text is not body text: code (script, style: their strings are read apart). The
// document's <title> is read apart too (`title: `); everything else in the head is read as the body.
const CODE = new Set(['script', 'style']);
// Phrasing elements: their text continues the line of the block around them.
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'label', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr']);
// Script types that are JavaScript; JSON-LD is read as JSON-LD.
const JS_TYPES = new Set(['', 'module', 'text/javascript', 'application/javascript']);

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const TEMPLATE_PLACEHOLDERS = new RegExp(`(${[CATALOG_PLACEHOLDER, BUILD_YEAR_PLACEHOLDER].map(escapeRegExp).join('|')})`, 'u');
const ANY_PLACEHOLDER = new RegExp([CATALOG_PLACEHOLDER, BUILD_YEAR_PLACEHOLDER].map(escapeRegExp).join('|'), 'gu');

const normalize = (text) => text.normalize('NFC').replace(/\s+/gu, ' ').trim();

/** A document parsed as the ledger reads it: noscript and pre parsed as markup, comments dropped. */
export const parseDocument = (html) => parse(html, { comment: false, blockTextElements: { script: true, style: true } });

/** Orders strings by Unicode code point (not UTF-16 unit, not locale): the ledger's sort. */
export function compareCodePoints(a, b) {
  const x = [...a];
  const y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = x[i].codePointAt(0) - y[i].codePointAt(0);
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

/**
 * The value at each placeholder of `template` in `text` ([{ placeholder, value }], in order), or
 * null when the text does not fit the template. Both are normalized first; a value is never empty.
 */
export function templateCaptures(template, text) {
  const parts = normalize(template).split(TEMPLATE_PLACEHOLDERS);
  const pattern = new RegExp(`^${parts.map((p, i) => (i % 2 ? '(.+?)' : escapeRegExp(p))).join('')}$`, 'su');
  const match = pattern.exec(normalize(text));
  if (!match) return null;
  return parts.filter((_, i) => i % 2).map((placeholder, k) => ({ placeholder, value: match[k + 1] }));
}

/** What the ledger records of `text` built with `template` (undefined: none). */
function templated(text, template) {
  if (template === undefined || template === null || templateCaptures(template, text) === null) return normalize(text);
  return normalize(template);
}

function addLine(lines, prefix, value) {
  const line = normalize(value);
  if (normalize(line.replace(ANY_PLACEHOLDER, ' '))) lines.add(`${prefix}${line}`);
}

const tagOf = (el) => el.rawTagName?.toLowerCase() ?? '';
const hasOwnText = (el) => el.childNodes.some((n) => n.nodeType === 3 && n.text.trim() !== '');
const ownTemplate = (el) => el.getAttribute(TEMPLATE_ATTR) ?? undefined;

/** Adds the body lines of element `el` (and of every element inside it, `title` aside) to `lines`. */
function readBlock(el, lines, title) {
  const template = ownTemplate(el);
  let buf = '';
  const flush = () => {
    addLine(lines, '', templated(buf, template));
    buf = '';
  };
  const walk = (node, join) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        buf += child.text;
        continue;
      }
      if (child.nodeType !== 1) continue; // comment
      const tag = tagOf(child);
      if (CODE.has(tag) || child === title) continue;
      const inLine = join && INLINE.has(tag);
      if (child.hasAttribute('data-catalog')) {
        // On a line of its own a placeholder says nothing: the line is dropped.
        if (inLine) buf += CATALOG_PLACEHOLDER;
        else flush();
      } else if (inLine) {
        if (tag === 'br') buf += ' ';
        const inner = ownTemplate(child);
        if (inner === undefined) walk(child, true);
        else {
          // An inline element with its own template: its text becomes the template, the spaces
          // around it stay so the words of the line do not run together.
          const before = buf;
          buf = '';
          walk(child, true);
          buf = `${before}${/^\s/u.test(buf) ? ' ' : ''}${templated(buf, inner)}${/\s$/u.test(buf) ? ' ' : ''}`;
        }
      } else {
        flush();
        readBlock(child, lines, title);
      }
    }
  };
  walk(el, hasOwnText(el));
  flush();
}

/** Every element of `el` (itself included). */
function* elementsOf(el) {
  yield el;
  for (const child of el.childNodes) if (child.nodeType === 1) yield* elementsOf(child);
}

/** The <title> of the document (an svg's <title> is not one). */
const documentTitle = (root) => root.querySelectorAll('title').find((t) => !t.closest('svg'));
const scriptType = (script) => (script.getAttribute('type') ?? '').trim().toLowerCase();
const jsonLdScripts = (root) => root.querySelectorAll('script').filter((s) => scriptType(s) === 'application/ld+json');
const NO_PAGE_URL = 'https://page-url-unknown.invalid/';

/**
 * The path (with its query) of a script or a stylesheet that `href` loads from the page's own
 * origin, resolved against the page's `url` (./a.js, ../a.js, /a.js, the origin written out), or
 * null when it is another origin's (or no URL). Without the page's URL only a root-relative path
 * can be resolved: a relative one fails the read.
 */
export function ownAssetPath(href, url) {
  const ref = (href ?? '').trim();
  if (ref === '') return null;
  const base = new URL(url ?? NO_PAGE_URL);
  let target;
  try {
    target = new URL(ref, base);
  } catch {
    return null;
  }
  if (target.origin !== base.origin) return null;
  if (url === undefined && !ref.startsWith('/')) throw new Error(`the page loads ${ref} relative to its own URL, which is unknown (pass { url })`);
  return `${target.pathname}${target.search}`;
}

/**
 * Calls visit(path, text, template) for every value of a JSON-LD block, `template` being the value
 * at the same path in the block's template (undefined when there is none).
 */
function walkJsonLd(value, template, path, visit) {
  if (Array.isArray(value)) {
    value.forEach((v, i) => walkJsonLd(v, Array.isArray(template) ? template[i] : undefined, `${path}[]`, visit));
  } else if (value !== null && typeof value === 'object') {
    // The block's own @type names the path; a nested node keeps its @type as a value.
    const type = path === '' && typeof value['@type'] === 'string' ? value['@type'] : null;
    const base = type ?? path;
    const sub = template !== null && typeof template === 'object' && !Array.isArray(template) ? template : {};
    for (const [key, v] of Object.entries(value)) {
      // The block's @type is in the path of every line; @context is a URL key (isUrlJsonLdPath).
      if (type !== null && key === '@type') continue;
      walkJsonLd(v, sub[key], base === '' ? key : `${base}.${key}`, visit);
    }
  } else if (value !== null) {
    visit(path, String(value), typeof template === 'string' || typeof template === 'number' ? String(template) : undefined);
  }
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** A block's data (it must parse: a broken block fails the read) and its template, if any. */
function jsonLdOf(script) {
  const data = JSON.parse(script.textContent);
  const raw = script.getAttribute(TEMPLATE_ATTR);
  return { data, template: raw === undefined ? undefined : parseJson(raw) };
}

function sorted(set) {
  return [...set].sort(compareCodePoints);
}

/** Text of a same-origin script or stylesheet; `asset` must return it, or the read fails. */
function assetText(href, asset) {
  const text = asset?.(href);
  if (text === undefined) throw new Error(`the page loads ${href} from its own origin, and it cannot be read${asset ? '' : ' (pass { asset })'}`);
  return text;
}

/**
 * The distinct copy lines of one HTML document (or fragment), sorted by code point. `asset(path)`
 * returns the text of a script or a stylesheet the page loads from its own origin (`/_astro/x.js`);
 * `url` is the page's URL, to resolve a relative asset URL and recognize its own origin.
 */
export function pageCopyLines(html, { asset, url } = {}) {
  const root = parseDocument(html);
  const lines = new Set();
  const title = documentTitle(root);
  if (title) addLine(lines, 'title: ', templated(title.text, ownTemplate(title)));
  for (const meta of root.querySelectorAll('meta')) {
    const prefix = metaPrefix(meta);
    if (prefix === null) continue;
    const value = templated(meta.getAttribute('content') ?? '', ownTemplate(meta));
    if (!(isUrlMetaKey(prefix.slice(0, -2)) && isUrl(value))) addLine(lines, prefix, value);
  }
  for (const script of jsonLdScripts(root)) {
    const { data, template } = jsonLdOf(script);
    walkJsonLd(data, template, '', (path, text, t) => {
      const value = templated(text, t);
      if (!(isUrlJsonLdPath(path) && isUrl(value))) addLine(lines, `jsonld: ${path}: `, value);
    });
  }
  for (const script of root.querySelectorAll('script')) {
    const type = scriptType(script);
    if (type === 'application/ld+json') continue;
    const src = script.getAttribute('src');
    const own = src === undefined ? null : ownAssetPath(src, url);
    if (!JS_TYPES.has(type)) addLine(lines, `script ${type}: `, script.textContent);
    else if (src === undefined) for (const s of scriptStrings(script.textContent)) addLine(lines, 'script: ', s);
    else if (own !== null) for (const s of scriptStrings(assetText(own, asset))) addLine(lines, 'script: ', s);
  }
  for (const style of root.querySelectorAll('style')) for (const s of cssStrings(style.textContent)) addLine(lines, 'css: ', s);
  for (const link of root.querySelectorAll('link')) {
    const own = /(^|\s)stylesheet(\s|$)/iu.test(link.getAttribute('rel') ?? '') ? ownAssetPath(link.getAttribute('href'), url) : null;
    if (own !== null) for (const s of cssStrings(assetText(own, asset))) addLine(lines, 'css: ', s);
  }
  readBlock(root.querySelector('html') ?? root, lines, title);
  for (const el of elementsOf(root)) {
    const tag = tagOf(el);
    for (const [name, value] of Object.entries(el.attributes)) {
      const prefix = attributePrefix(tag, name, el);
      if (prefix === null) continue;
      // A style attribute is CSS: the strings of its declarations, as in a stylesheet.
      if (name.toLowerCase() === 'style') for (const s of cssStrings(value)) addLine(lines, prefix, s);
      else addLine(lines, prefix, templated(value, el.getAttribute(`${TEMPLATE_ATTR}-${name.toLowerCase()}`) ?? undefined));
    }
  }
  return sorted(lines);
}

/**
 * Every piece of copy of a page that carries a template: [{ where, template, text }], `text` being
 * what the page shows. tests/dist/copy-ledger.test.mjs checks that each fits its template and that
 * each marked value is a catalog value (or the year).
 */
export function templateSlots(html) {
  const root = parseDocument(html);
  const slots = [];
  for (const el of root.querySelectorAll(`[${TEMPLATE_ATTR}]`)) {
    const tag = tagOf(el);
    const template = el.getAttribute(TEMPLATE_ATTR);
    if (tag === 'script') {
      const { data, template: t } = jsonLdOf(el);
      if (t === undefined) slots.push({ where: '<script data-copy-template> (not JSON)', template, text: '' });
      walkJsonLd(data, t, '', (path, text, tpl) => {
        if (tpl !== undefined && TEMPLATE_PLACEHOLDERS.test(tpl)) slots.push({ where: `jsonld ${path}`, template: tpl, text });
      });
    } else {
      slots.push({ where: `<${tag}>`, template, text: tag === 'meta' ? el.getAttribute('content') ?? '' : el.text });
    }
  }
  // data-copy-template-<name>: the template of attribute <name>.
  for (const el of elementsOf(root)) {
    for (const [name, template] of Object.entries(el.attributes)) {
      const attr = name.toLowerCase().startsWith(`${TEMPLATE_ATTR}-`) ? name.slice(TEMPLATE_ATTR.length + 1).toLowerCase() : null;
      if (attr !== null) slots.push({ where: `<${tagOf(el)} ${attr}>`, template, text: el.getAttribute(attr) ?? '' });
    }
  }
  return slots;
}

/** The ledger of pages already read: every line of `perPage` (arrays of lines), once, sorted. */
export function mergeCopyLines(perPage) {
  const lines = new Set();
  for (const page of perPage) for (const line of page) lines.add(line);
  return sorted(lines);
}

/** The ledger of a set of pages (HTML strings, any order): their copy lines, merged and sorted. */
export const copyLedger = (htmlPages, options) => mergeCopyLines([...htmlPages].map((html) => pageCopyLines(html, options)));

/** File content of a ledger: one line each, LF, a final newline (empty ledger: empty file). */
export const formatLedger = (lines) => lines.map((l) => `${l}\n`).join('');

/** Lines of a ledger file. */
export const parseLedger = (text) => text.split('\n').filter((l) => l !== '');

/** Lines only in `built` (added) and only in `committed` (removed), each sorted. */
export function diffLedger(committed, built) {
  const was = new Set(committed);
  const now = new Set(built);
  return { added: built.filter((l) => !was.has(l)), removed: committed.filter((l) => !now.has(l)) };
}
