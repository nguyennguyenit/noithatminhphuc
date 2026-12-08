// The visible-copy ledger (tests/dist/copy-ledger.test.mjs) replaced a scan of the page sources:
// on main (3a6f8e1) tests/fabricated-content.test.mjs ran findFabricated over SCANNED below, each
// file read whole as UTF-8, so a made-up claim anywhere in those files was caught, wherever it
// ended up on the site. This test compares the two on the same sources and the same build: every
// place of a built page that source text reaches is a place where the old guard catches a claim
// written into the source, so the ledger must catch it there too:
// 1. Every fragment of those sources (what lies between markup and code delimiters, with a letter
//    in it) that a built page shows or says, as a text node, an attribute, a meta, a JSON-LD
//    value, or a string of a script or a stylesheet the page loads, is in the ledger or is a
//    catalog value.
// 2. A made-up claim written into any such place, into a new data-* attribute or a new style
//    declaration of any element the sources write (a script, a stylesheet and a meta included),
//    changes the ledger, or, under a catalog mark, fails the marked-value check
//    (tests/dist/copy-ledger-marks.mjs).
// The test does not ask the ledger's helpers what they leave out. The places it may leave unread
// are listed here, each with the reason it holds no copy: TECHNICAL_KEYS (an attribute key whose
// value is never shown), TECHNICAL_METAS (a meta whose content is an instruction), a value that is
// never shown (valueNotShown), CSS outside a shown declaration (cssPlace). Any other place the
// ledger does not read fails the test; run it with an older helper to count what it misses.
// Run: pnpm build && pnpm test:dist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { normalizeText } from '../helpers/fabricated-content.mjs';
import { pageCopyLines, parseDocument } from '../helpers/copy-ledger.mjs';
import { cssStringSpans, scriptStringSpans } from '../helpers/copy-ledger-strings.mjs';
import { builtCatalog, isCatalogValue, markProblems } from './copy-ledger-marks.mjs';
import { REPO, SITE, assertFreshBuild, builtAsset, builtPages } from './dist-helpers.mjs';

assertFreshBuild();

// The old guard's sources and reading, as on main 3a6f8e1 (tests/fabricated-content.test.mjs).
const SCANNED = ['src/pages', 'src/components', 'src/layouts', 'src/lib/seo', 'src/lib/navigation.ts', 'src/lib/utils.ts'];
function files(rel) {
  const abs = path.join(REPO, rel);
  if (statSync(abs).isFile()) return [rel];
  return readdirSync(abs, { withFileTypes: true }).flatMap((e) => files(path.join(rel, e.name)));
}
const SOURCES = SCANNED.flatMap(files).map((file) => ({ file, text: readFileSync(path.join(REPO, file), 'utf8') }));

const CLAIM = 'Giao hàng miễn phí toàn quốc.'.normalize('NFC');
const squash = (text) => normalizeText(text).trim();

/** Fragment -> the first source file it is in. */
function sourceFragments() {
  const out = new Map();
  for (const { file, text } of SOURCES) {
    for (const piece of text.split(/[<>{}=`"'$\r\n]/u)) {
      // Entities as the page shows them (&amp; -> &).
      const fragment = squash(parseDocument(piece).text);
      if (/\p{L}/u.test(fragment) && !out.has(fragment)) out.set(fragment, file);
    }
  }
  return out;
}

/** Tags the sources write (<script, <meta, <p, ...): elements a claim can be added to. */
const SOURCE_TAGS = new Set(SOURCES.flatMap(({ text }) => [...text.matchAll(/<([a-z][a-z0-9-]*)[\s/>]/gu)].map((m) => m[1])));

// ---- what may stay unread, and why: the test's own list, not the helpers' -----------------------
// A key or a location that never holds copy: neither its text nor a claim written there is read.
const byKey = (reason) => ({ reason, inject: false });
// A value that is no copy (a URL, an empty flag, a template): its text need not be in the ledger,
// but a claim written there makes it a different value, which must be read (or fail a mark check).
const byValue = (reason) => ({ reason, inject: true });

/** Attribute keys whose value is never shown, said, or indexed as text. */
const TECHNICAL_KEYS = new Map([
  ...['class', 'id', 'slot', 'nonce'].map((k) => [k, 'a hook for styles or scripts']),
  ...['href', 'src', 'srcset', 'action', 'xmlns', 'itemtype'].map((k) => [k, 'a URL the browser fetches or goes to']),
  ...['type', 'name', 'rel', 'target', 'for', 'role', 'method', 'autocomplete', 'inputmode', 'enctype', 'crossorigin', 'loading', 'decoding', 'fetchpriority', 'as', 'media', 'sizes', 'lang', 'charset', 'property', 'itemprop', 'tabindex', 'datetime', 'list', 'form', 'referrerpolicy', 'pattern', 'accept', 'scope']
    .map((k) => [k, 'a keyword, a key or a reference the browser interprets']),
  ...['width', 'height', 'rows', 'cols', 'min', 'max', 'step', 'minlength', 'maxlength', 'colspan', 'rowspan'].map((k) => [k, 'a number']),
  ...['hidden', 'disabled', 'required', 'readonly', 'selected', 'checked', 'open', 'async', 'defer', 'novalidate', 'popover', 'inert', 'multiple'].map((k) => [k, 'a boolean state']),
  ...['aria-hidden', 'aria-expanded', 'aria-pressed', 'aria-current', 'aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-live', 'aria-modal', 'aria-haspopup', 'aria-selected', 'aria-atomic', 'aria-invalid', 'aria-busy', 'aria-required', 'aria-orientation', 'aria-disabled']
    .map((k) => [k, 'an accessibility state or reference (the aria-* that hold words are read)']),
  ...['d', 'viewbox', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-rule', 'clip-rule', 'points', 'transform', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'opacity', 'focusable', 'preserveaspectratio', 'stop-color', 'offset']
    .map((k) => [k, 'svg geometry or paint']),
]);
/** Metas whose content is an instruction to a browser, a crawler or a tool. */
const TECHNICAL_METAS = new Map([['viewport', 'layout instruction'], ['robots', 'crawler instruction'], ['generator', 'the build tool'], ['theme-color', 'browser chrome colour'], ['format-detection', 'browser instruction']]);
/** Metas and JSON-LD keys whose value, when it is one absolute URL, is a link, not text. */
const URL_META = /^(og|twitter):(url|image)(:(url|secure_url))?$/u;
const URL_JSONLD = new Set(['@context', '@id', 'url', 'item', 'image', 'logo', 'sameAs']);
const isAbsoluteUrl = (value) => /^https?:\/\/\S+$/u.test(value.trim());

const tagOf = (el) => el.rawTagName?.toLowerCase() ?? '';
const attr = (el, name) => el.getAttribute(name) ?? '';

/** Why the value attribute of `el` is never shown (null when it is shown). */
function valueNotShown(el) {
  const tag = tagOf(el);
  if (tag === 'input') return ['hidden', 'checkbox', 'radio'].includes(attr(el, 'type').toLowerCase()) ? byKey(`the value an input ${attr(el, 'type')} sends`) : null;
  if (tag === 'option' && !el.closest('datalist')) return byKey('the value a select option sends');
  if (tag === 'button') return byKey('the value a button sends');
  return null;
}

/** Why an attribute holds no copy (null when it does), by its key and value only. */
function attributeExemption(el, name) {
  const key = name.toLowerCase();
  const value = attr(el, name).trim();
  if (TECHNICAL_KEYS.has(key)) return byKey(`${key}: ${TECHNICAL_KEYS.get(key)}`);
  if (key === 'value') return valueNotShown(el);
  if (tagOf(el) === 'meta' && key === 'content') {
    const meta = (el.getAttribute('name') ?? el.getAttribute('property') ?? '').toLowerCase();
    if (TECHNICAL_METAS.has(meta)) return byKey(`meta ${meta}: ${TECHNICAL_METAS.get(meta)}`);
    if (el.hasAttribute('http-equiv')) return byKey('meta http-equiv: a pragma to the browser');
    if (URL_META.test(meta) && isAbsoluteUrl(value)) return byValue(`meta ${meta}: one absolute URL`);
  }
  if (key.startsWith('data-copy-template')) return byValue('the template of another piece of copy, checked to fit it');
  if (key.startsWith('data-astro-cid-') && value === '') return byValue('an empty Astro style hook');
  if (key === 'data-catalog' && /^(true)?$/u.test(value)) return byValue('an empty catalog flag');
  if (key === 'data-option-label' && value === '') return byValue('an empty catalog flag');
  if (key === 'data-gallery-thumb' && isAbsoluteUrl(value)) return byValue('an image URL');
  return null;
}

/**
 * Why a CSS string at [start, end) of `css` holds no copy (null when it does), read by this test
 * on its own: the text from the last { ; } before it says whether it is in a declaration and which
 * one, the first { ; } after it whether that "declaration" is a selector.
 */
function cssPlace(css, start, end) {
  const before = css.slice(0, start);
  const from = Math.max(before.lastIndexOf('{'), before.lastIndexOf(';'), before.lastIndexOf('}')) + 1;
  const context = before.slice(from).replace(/\/\*[\s\S]*?\*\//gu, ' ');
  const next = css.slice(end).search(/[{;}]/u);
  if (next !== -1 && css[end + next] === '{') return byKey('CSS: a selector');
  const prop = /^\s*(--[\w-]+|-?[a-z][\w-]*)\s*:/iu.exec(context)?.[1]?.toLowerCase();
  if (prop === undefined) return byKey('CSS: an at-rule prelude or a selector');
  if (/url\(\s*$/iu.test(context)) return byKey('CSS: a url()');
  if (['font-family', 'src', 'syntax', 'font-feature-settings', 'font-variation-settings'].includes(prop) || prop.startsWith('--font-')) return byKey(`CSS: a font name (${prop})`);
  return null;
}

// ---- the places of a page ----------------------------------------------------------------------
function* nodesOf(node) {
  yield node;
  for (const child of node.childNodes ?? []) yield* nodesOf(child);
}
const elementsOf = (root) => [...nodesOf(root)].filter((n) => n.nodeType === 1 && n.rawTagName);
const insideCode = (node) => ['script', 'style'].includes(tagOf(node.parentNode ?? {}));
const textNodesOf = (root) => [...nodesOf(root)].filter((n) => n.nodeType === 3 && !insideCode(n));
const splice = (text, at, insert) => `${text.slice(0, at)}${insert}${text.slice(at)}`;
const scriptType = (s) => attr(s, 'type').trim().toLowerCase();

/** The path a page at `route` loads `href` from, when it is the site's own origin (else null). */
function ownPath(href, route) {
  if (!href?.trim()) return null;
  const base = new URL(route, SITE);
  const url = new URL(href.trim(), base);
  return url.origin === base.origin ? `${url.pathname}${url.search}` : null;
}

/** JSON-LD values: [{ keys, value }]. */
function jsonLdValues(value, keys = []) {
  if (Array.isArray(value)) return value.flatMap((v, i) => jsonLdValues(v, [...keys, i]));
  if (value !== null && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => jsonLdValues(v, [...keys, k]));
  return value === null ? [] : [{ keys, value: String(value) }];
}

/** Places of the CSS `css` (a stylesheet or a style attribute): one per string. */
const cssPlaces = (css, where, write) => cssStringSpans(css).map((span) => {
  const start = css.lastIndexOf(css[span.insertAt], span.insertAt - 1);
  return { kind: 'css', where, value: span.value, exempt: cssPlace(css, start, span.insertAt), write: () => write(splice(css, span.insertAt, ` ${CLAIM}`)) };
});

/**
 * Every place of a page that shows or says text, or could: { kind, where, value, exempt, write,
 * probe }. `exempt` is why the place holds no copy (null: it does), byKey or byValue; write() returns the page
 * (and the asset it changed) with CLAIM written into it. A probe is a place the sources could add:
 * a data-* attribute or a style declaration on an element of a tag they write.
 */
function placesOf(html, route) {
  const root = parseDocument(html);
  const places = [];
  const withAttribute = (j, name, value) => () => {
    const r = parseDocument(html);
    elementsOf(r)[j].setAttribute(name, value);
    return { html: r.toString() };
  };
  textNodesOf(root).forEach((node, i) => {
    places.push({ kind: 'text', where: tagOf(node.parentNode ?? {}) || 'document', value: node.text, exempt: null, write: () => ({ html: splice(html, textNodesOf(parseDocument(html))[i].range[1], ` ${CLAIM}`) }) });
  });
  elementsOf(root).forEach((el, j) => {
    const tag = tagOf(el);
    for (const [name, value] of Object.entries(el.attributes)) {
      if (name.toLowerCase() === 'style') {
        places.push(...cssPlaces(value, `${tag} style`, (css) => withAttribute(j, name, css)()));
        continue;
      }
      places.push({ kind: 'attribute', where: `${tag} ${name}`, value, exempt: attributeExemption(el, name), write: withAttribute(j, name, `${value} ${CLAIM}`) });
    }
    if (SOURCE_TAGS.has(tag)) {
      places.push({ kind: 'probe', where: `${tag} data-message`, value: '', exempt: null, probe: true, write: withAttribute(j, 'data-message', CLAIM) });
      const style = el.getAttribute('style');
      places.push({ kind: 'probe', where: `${tag} style`, value: '', exempt: null, probe: true, write: withAttribute(j, 'style', `${style ? `${style};` : ''}--message:'${CLAIM}'`) });
    }
  });
  root.querySelectorAll('script').forEach((script, k) => {
    const type = scriptType(script);
    const body = script.childNodes[0];
    if (type === 'application/ld+json') {
      const data = JSON.parse(script.textContent);
      for (const { keys, value } of jsonLdValues(data)) {
        const last = keys.findLast((k) => typeof k === 'string');
        const exempt = URL_JSONLD.has(last) && isAbsoluteUrl(value) ? byValue(`JSON-LD ${last}: one absolute URL`) : null;
        const write = () => {
          const copy = JSON.parse(script.textContent);
          let at = copy;
          for (const key of keys.slice(0, -1)) at = at[key];
          at[keys.at(-1)] = `${value} ${CLAIM}`;
          const node = parseDocument(html).querySelectorAll('script')[k].childNodes[0];
          return { html: `${html.slice(0, node.range[0])}${JSON.stringify(copy)}${html.slice(node.range[1])}` };
        };
        places.push({ kind: 'jsonld', where: keys.join('.'), value, exempt, write });
      }
      return;
    }
    const src = script.getAttribute('src');
    if (src !== undefined) {
      const own = ownPath(src, route);
      if (own !== null) places.push(...assetPlaces(html, own, 'script'));
      return;
    }
    for (const span of scriptStringSpans(script.textContent)) {
      places.push({ kind: 'script', where: 'inline', value: span.text, exempt: null, write: () => ({ html: splice(html, body.range[0] + span.insertAt, ` ${CLAIM}`) }) });
    }
  });
  for (const style of root.querySelectorAll('style')) {
    const body = style.childNodes[0];
    if (body) places.push(...cssPlaces(style.textContent, 'inline', (css) => ({ html: `${html.slice(0, body.range[0])}${css}${html.slice(body.range[1])}` })));
  }
  for (const link of root.querySelectorAll('link')) {
    const own = /(^|\s)stylesheet(\s|$)/iu.test(attr(link, 'rel')) ? ownPath(link.getAttribute('href'), route) : null;
    if (own !== null) places.push(...assetPlaces(html, own, 'css'));
  }
  return places;
}

/** The places of a script or stylesheet the page loads from the output. */
function assetPlaces(html, href, kind) {
  const text = builtAsset(href);
  assert.ok(text !== undefined, `${href} is loaded but not in the output`);
  const changed = (asset) => ({ html, assets: { [href]: asset } });
  if (kind === 'css') return cssPlaces(text, href, changed);
  return scriptStringSpans(text).map((span) => ({ kind, where: href, value: span.text, exempt: null, write: () => changed(splice(text, span.insertAt, ` ${CLAIM}`)) }));
}

test('the ledger catches every claim the old guard catches in the source text a page shows; it leaves out no element or attribute whole', async (t) => {
  const fragments = [...sourceFragments()];
  assert.ok(fragments.length > 500, `positive control: ${fragments.length} source fragments`);
  for (const tag of ['script', 'style', 'meta', 'p']) assert.ok(SOURCE_TAGS.has(tag), `positive control: the sources write <${tag}>`);
  const catalog = builtCatalog();
  const pages = await builtPages();
  const read = (html, route, assets = {}) => pageCopyLines(html, { asset: (href) => assets[href] ?? builtAsset(href), url: new URL(route, SITE).href });
  const byRoute = new Map([...pages].map(([route, html]) => [route, read(html, route)]));
  const ledgerText = [...new Set([...byRoute.values()].flat())].join('\n');
  const seen = new Set();
  const exempt = new Map();
  const unread = [];
  const silent = [];
  const reached = new Map();
  for (const [route, html] of pages) {
    for (const place of placesOf(html, route)) {
      const value = squash(place.value);
      const key = `${place.kind}\0${place.where}\0${value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const hits = place.probe ? [] : fragments.filter(([f]) => value.includes(f));
      if (!place.probe && hits.length === 0) continue;
      if (place.exempt) {
        exempt.set(place.exempt.reason, (exempt.get(place.exempt.reason) ?? 0) + 1);
        if (!place.exempt.inject) continue;
      }
      const kind = place.kind === 'attribute' || place.kind === 'probe' ? `${place.kind} ${place.where}` : place.kind;
      reached.set(kind, (reached.get(kind) ?? 0) + 1);
      if (!place.exempt) {
        for (const [f, file] of hits) {
          if (!ledgerText.includes(f) && !isCatalogValue(catalog, f) && !catalog.optionLabels.has(f)) unread.push(`${route} ${place.kind} ${place.where}: "${f}" (${file})`);
        }
      }
      const { html: changed, assets } = place.write();
      if (!read(changed, route, assets).some((l) => l.includes(CLAIM)) && markProblems(changed, catalog).bad.length === 0) silent.push(`${route} ${place.kind} ${place.where}: "${value.slice(0, 80)}"`);
    }
  }
  const summary = [...reached].sort().map(([k, n]) => `${k}: ${n}`).join(', ');
  for (const where of ['text', 'attribute input placeholder', 'attribute button data-quote-product', 'attribute img alt', 'attribute meta content', 'jsonld', 'script', 'probe script data-message', 'probe style data-message', 'probe meta data-message', 'probe p style']) {
    assert.ok(reached.has(where), `positive control: no place of kind ${where} (${summary})`);
  }
  t.diagnostic(`places read, by kind: ${reached.size} kinds, ${[...reached.values()].reduce((a, b) => a + b, 0)} places`);
  t.diagnostic(`places left out, by reason: ${[...exempt].sort().map(([k, n]) => `${k}: ${n}`).join('; ')}`);
  t.diagnostic(`silent places: ${silent.length}, unread fragments: ${unread.length}`);
  assert.deepEqual(unread, [], 'source text a page shows that is not in the ledger');
  assert.deepEqual(silent, [], 'a claim written into these places changes neither the ledger nor a mark check');
});
