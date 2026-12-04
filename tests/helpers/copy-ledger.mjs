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
// - Attribute text of every element in the body: `alt: `, `aria-label: `, `title-attr: ` (the
//   title attribute), inside a data-catalog element too.
// - The head: `title: ` (the <title>), `meta title: `, `meta description: `, and every og:* and
//   twitter:* meta as `og:title: `, `twitter:card: `, ...
// - Every value of every JSON-LD block, `jsonld: <key path>: ` with the path from the block's
//   @type (`Product.offers.price`, `BreadcrumbList.itemListElement[].name`); @context is not copy.
// - Not copy: script and style text, noscript, template, svg text, comments, other meta (viewport,
//   generator, robots). A meta or JSON-LD value that is one absolute URL is `[url]` (its origin
//   depends on the build's site URL, a product URL on the catalog), so the line says nothing.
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
//   or of a JSON-LD block (the JSON with each marked value replaced); data-copy-template-alt,
//   -aria-label, -title of that attribute. The line is the template when the text fits it (each
//   placeholder standing for a non-empty value), otherwise the text as it is: a sentence added
//   beside a marked value never fits and shows. What a marked value may hold (a model title, a
//   price, a count, the year) is checked on the build by tests/dist/copy-ledger.test.mjs through
//   templateSlots().
import { parse } from 'node-html-parser';

export const LEDGER_FILE = 'tests/copy-ledger.txt';
export const CATALOG_PLACEHOLDER = '[catalog]';
export const BUILD_YEAR_PLACEHOLDER = '[năm build]';
export const URL_PLACEHOLDER = '[url]';
export const TEMPLATE_ATTR = 'data-copy-template';
/** Attributes whose text is copy, with the prefix of their lines. */
export const COPY_ATTRIBUTES = [['alt', 'alt'], ['aria-label', 'aria-label'], ['title', 'title-attr']];

const SKIPPED = new Set(['script', 'style', 'noscript', 'template', 'svg', 'head']);
// Elements whose attributes are not on the page: their content is code or inert markup.
const NO_ATTRIBUTES = new Set(['script', 'style', 'noscript', 'template', 'head']);
// Phrasing elements: their text continues the line of the block around them.
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'label', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr']);

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
const TEMPLATE_PLACEHOLDERS = new RegExp(`(${[CATALOG_PLACEHOLDER, BUILD_YEAR_PLACEHOLDER].map(escapeRegExp).join('|')})`, 'u');
const ANY_PLACEHOLDER = new RegExp([CATALOG_PLACEHOLDER, BUILD_YEAR_PLACEHOLDER, URL_PLACEHOLDER].map(escapeRegExp).join('|'), 'gu');

const normalize = (text) => text.normalize('NFC').replace(/\s+/gu, ' ').trim();
const isUrl = (value) => /^https?:\/\/\S+$/u.test(value);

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

/** Adds the body lines of element `el` (and of every element inside it) to `lines`. */
function readBlock(el, lines) {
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
      if (SKIPPED.has(tag)) continue;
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
        readBlock(child, lines);
      }
    }
  };
  walk(el, hasOwnText(el));
  flush();
}

/** Every element of `el` (itself included) whose attributes are on the page. */
function* elementsOf(el) {
  if (NO_ATTRIBUTES.has(tagOf(el))) return;
  yield el;
  for (const child of el.childNodes) if (child.nodeType === 1) yield* elementsOf(child);
}

/** [name or property, line prefix] of a meta whose content is copy, else null. */
function metaKey(meta) {
  const key = meta.getAttribute('name') ?? meta.getAttribute('property') ?? '';
  if (key === 'description' || key === 'title') return [key, `meta ${key}: `];
  if (/^(og|twitter):/u.test(key)) return [key, `${key}: `];
  return null;
}

/** The <title> of the document (an svg's <title> is not one). */
const documentTitle = (root) => root.querySelectorAll('title').find((t) => !t.closest('svg'));
const jsonLdScripts = (root) => root.querySelectorAll('script').filter((s) => s.getAttribute('type') === 'application/ld+json');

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
      if (key === '@context' || (type !== null && key === '@type')) continue;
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

/** The distinct copy lines of one HTML document (or fragment), sorted by code point. */
export function pageCopyLines(html) {
  const root = parse(html, { comment: false });
  const lines = new Set();
  const title = documentTitle(root);
  if (title) addLine(lines, 'title: ', templated(title.text, ownTemplate(title)));
  for (const meta of root.querySelectorAll('meta')) {
    const key = metaKey(meta);
    if (!key) continue;
    const value = templated(meta.getAttribute('content') ?? '', ownTemplate(meta));
    addLine(lines, key[1], isUrl(value) ? URL_PLACEHOLDER : value);
  }
  for (const script of jsonLdScripts(root)) {
    const { data, template } = jsonLdOf(script);
    walkJsonLd(data, template, '', (path, text, t) => {
      const value = templated(text, t);
      addLine(lines, `jsonld: ${path}: `, isUrl(value) ? URL_PLACEHOLDER : value);
    });
  }
  const body = root.querySelector('body') ?? root;
  readBlock(body, lines);
  for (const el of elementsOf(body)) {
    for (const [attr, prefix] of COPY_ATTRIBUTES) {
      const value = el.getAttribute(attr);
      if (value !== undefined) addLine(lines, `${prefix}: `, templated(value, el.getAttribute(`${TEMPLATE_ATTR}-${attr}`) ?? undefined));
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
  const root = parse(html, { comment: false });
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
  for (const [attr] of COPY_ATTRIBUTES) {
    for (const el of root.querySelectorAll(`[${TEMPLATE_ATTR}-${attr}]`)) {
      slots.push({ where: `<${tagOf(el)} ${attr}>`, template: el.getAttribute(`${TEMPLATE_ATTR}-${attr}`), text: el.getAttribute(attr) ?? '' });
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
export const copyLedger = (htmlPages) => mergeCopyLines([...htmlPages].map(pageCopyLines));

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
