// The visible-copy ledger (tests/dist/copy-ledger.test.mjs) replaced a scan of the page sources:
// on main (3a6f8e1) tests/fabricated-content.test.mjs ran findFabricated over SCANNED below, each
// file read whole as UTF-8, so a made-up claim anywhere in those files was caught, wherever it
// ended up on the site. The ledger must cover at least that, for every piece of that text that
// reaches a built page:
// 1. Every fragment of those sources (what lies between markup and code delimiters, with a letter
//    in it) that a built page shows or says, as a text node, an attribute, a meta, a JSON-LD
//    value, or a string of a script or a stylesheet the page loads, is in the ledger or is a
//    catalog value. It may sit unread only in a technical place, each with its reason in
//    tests/helpers/copy-ledger-technical.mjs and copy-ledger-strings.mjs: a technical attribute,
//    a technical meta, a URL under a URL key, a JSON-LD @context, a font name, a CSS selector.
// 2. A made-up claim written into any place such a fragment reaches changes the ledger, or, under
//    a catalog mark, fails the marked-value check (tests/dist/copy-ledger-marks.mjs).
// Run: pnpm build && pnpm test:dist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { normalizeText } from '../helpers/fabricated-content.mjs';
import { pageCopyLines, parseDocument } from '../helpers/copy-ledger.mjs';
import { attributePrefix, isUrl, isUrlJsonLdPath, isUrlMetaKey, metaPrefix } from '../helpers/copy-ledger-technical.mjs';
import { cssStringSpans, scriptStringSpans } from '../helpers/copy-ledger-strings.mjs';
import { builtCatalog, isCatalogValue, markProblems } from './copy-ledger-marks.mjs';
import { REPO, assertFreshBuild, builtAsset, builtPages } from './dist-helpers.mjs';

assertFreshBuild();

// The old guard's sources and reading, as on main 3a6f8e1 (tests/fabricated-content.test.mjs).
const SCANNED = ['src/pages', 'src/components', 'src/layouts', 'src/lib/seo', 'src/lib/navigation.ts', 'src/lib/utils.ts'];
function files(rel) {
  const abs = path.join(REPO, rel);
  if (statSync(abs).isFile()) return [rel];
  return readdirSync(abs, { withFileTypes: true }).flatMap((e) => files(path.join(rel, e.name)));
}

const CLAIM = 'Giao hàng miễn phí toàn quốc.'.normalize('NFC');
const squash = (text) => normalizeText(text).trim();

/** Fragment -> the first source file it is in. */
function sourceFragments() {
  const out = new Map();
  for (const file of SCANNED.flatMap(files)) {
    for (const piece of readFileSync(path.join(REPO, file), 'utf8').split(/[<>{}=`"'$\r\n]/u)) {
      // Entities as the page shows them (&amp; -> &).
      const fragment = squash(parseDocument(piece).text);
      if (/\p{L}/u.test(fragment) && !out.has(fragment)) out.set(fragment, file);
    }
  }
  return out;
}

const tagOf = (el) => el.rawTagName?.toLowerCase() ?? '';
function* nodesOf(node) {
  yield node;
  for (const child of node.childNodes ?? []) yield* nodesOf(child);
}
const elementsOf = (root) => [...nodesOf(root)].filter((n) => n.nodeType === 1);
const insideCode = (node) => ['script', 'style'].includes(tagOf(node.parentNode ?? {}));
const textNodesOf = (root) => [...nodesOf(root)].filter((n) => n.nodeType === 3 && !insideCode(n));
const splice = (text, at, insert) => `${text.slice(0, at)}${insert}${text.slice(at)}`;
const scriptType = (s) => (s.getAttribute('type') ?? '').trim().toLowerCase();
const sameOrigin = (href) => href.startsWith('/') && !href.startsWith('//');

/** JSON-LD values: [{ keys, last, value }]. */
function jsonLdValues(value, keys = []) {
  if (Array.isArray(value)) return value.flatMap((v, i) => jsonLdValues(v, [...keys, i]));
  if (value !== null && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => jsonLdValues(v, [...keys, k]));
  if (value === null) return [];
  const last = keys.findLast((k) => typeof k === 'string') ?? '';
  return [{ keys, last, value: String(value) }];
}

/**
 * Every place of a page that shows or says text: { kind, where, value, read, why, write }. `read`
 * is false where the ledger leaves the text out on purpose (`why`); write() returns the page (and
 * the asset it changed) with CLAIM written into that place.
 */
function placesOf(html) {
  const root = parseDocument(html);
  const places = [];
  textNodesOf(root).forEach((node, i) => {
    places.push({ kind: 'text', where: tagOf(node.parentNode ?? {}) || 'document', value: node.text, read: true, write: () => ({ html: splice(html, textNodesOf(parseDocument(html))[i].range[1], ` ${CLAIM}`) }) });
  });
  elementsOf(root).forEach((el, j) => {
    const tag = tagOf(el);
    for (const [name, value] of Object.entries(el.attributes)) {
      let read;
      let why;
      if (tag === 'meta') {
        const prefix = metaPrefix(el);
        read = name === 'content' && prefix !== null && !(isUrlMetaKey(prefix.slice(0, -2)) && isUrl(squash(value)));
        why = name !== 'content' ? 'meta key' : prefix === null ? 'technical meta' : 'URL under a URL meta key';
      } else if (tag === 'script' || tag === 'style') {
        read = false;
        why = 'script or style attribute';
      } else {
        read = attributePrefix(tag, name, el) !== null;
        why = 'technical attribute';
      }
      const write = () => {
        const r = parseDocument(html);
        elementsOf(r)[j].setAttribute(name, `${value} ${CLAIM}`);
        return { html: r.toString() };
      };
      places.push({ kind: 'attribute', where: tag === 'meta' ? `meta ${el.getAttribute('name') ?? el.getAttribute('property') ?? ''}` : name, value, read, why: read ? undefined : `${why} (${tag} ${name})`, write });
    }
  });
  const scripts = root.querySelectorAll('script');
  scripts.forEach((script, k) => {
    const type = scriptType(script);
    const body = script.childNodes[0];
    if (type === 'application/ld+json') {
      const data = JSON.parse(script.textContent);
      for (const { keys, last, value } of jsonLdValues(data)) {
        const read = last !== '@context' && !(isUrlJsonLdPath(last) && isUrl(value));
        const write = () => {
          const copy = JSON.parse(script.textContent);
          let at = copy;
          for (const key of keys.slice(0, -1)) at = at[key];
          at[keys.at(-1)] = `${value} ${CLAIM}`;
          const node = parseDocument(html).querySelectorAll('script')[k].childNodes[0];
          return { html: `${html.slice(0, node.range[0])}${JSON.stringify(copy)}${html.slice(node.range[1])}` };
        };
        places.push({ kind: 'jsonld', where: keys.join('.'), value, read, why: read ? undefined : `${last === '@context' ? '@context' : 'URL under a URL key'} (${keys.join('.')})`, write });
      }
      return;
    }
    const src = script.getAttribute('src');
    if (src !== undefined) {
      if (sameOrigin(src)) places.push(...assetPlaces(html, src, 'script'));
      return;
    }
    for (const span of scriptStringSpans(script.textContent)) {
      places.push({ kind: 'script', where: 'inline', value: span.text, read: true, write: () => ({ html: splice(html, body.range[0] + span.insertAt, ` ${CLAIM}`) }) });
    }
  });
  for (const style of root.querySelectorAll('style')) {
    const body = style.childNodes[0];
    for (const span of cssStringSpans(style.textContent)) {
      places.push({ kind: 'css', where: 'inline', value: span.value, read: span.copy, why: 'CSS font name, selector, at-rule or url()', write: () => ({ html: splice(html, body.range[0] + span.insertAt, ` ${CLAIM}`) }) });
    }
  }
  for (const link of root.querySelectorAll('link')) {
    const href = link.getAttribute('href') ?? '';
    if (/(^|\s)stylesheet(\s|$)/iu.test(link.getAttribute('rel') ?? '') && sameOrigin(href)) places.push(...assetPlaces(html, href, 'css'));
  }
  return places;
}

/** The places of a script or stylesheet the page loads from the output. */
function assetPlaces(html, href, kind) {
  const text = builtAsset(href);
  assert.ok(text !== undefined, `${href} is loaded but not in the output`);
  const spans = kind === 'script' ? scriptStringSpans(text).map((s) => ({ value: s.text, insertAt: s.insertAt, copy: true })) : cssStringSpans(text);
  return spans.map((span) => ({
    kind, where: href, value: span.value, read: span.copy, why: 'CSS font name, selector, at-rule or url()',
    write: () => ({ html, assets: { [href]: splice(text, span.insertAt, ` ${CLAIM}`) } }),
  }));
}

test('the ledger reads every source text the old guard scanned that reaches a page; a claim written there shows', async () => {
  const fragments = [...sourceFragments()];
  assert.ok(fragments.length > 500, `positive control: ${fragments.length} source fragments`);
  const catalog = builtCatalog();
  const pages = await builtPages();
  const byRoute = new Map([...pages].map(([route, html]) => [route, pageCopyLines(html, { asset: builtAsset })]));
  const ledgerText = [...new Set([...byRoute.values()].flat())].join('\n');
  const seen = new Set();
  const exempt = new Map();
  const unread = [];
  const silent = [];
  const reached = new Map();
  for (const [route, html] of pages) {
    for (const place of placesOf(html)) {
      const value = squash(place.value);
      const key = `${place.kind}\0${place.where}\0${value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const hits = fragments.filter(([f]) => value.includes(f));
      if (hits.length === 0) continue;
      if (!place.read) {
        exempt.set(place.why, (exempt.get(place.why) ?? 0) + 1);
        continue;
      }
      reached.set(`${place.kind} ${place.kind === 'attribute' ? place.where : ''}`.trim(), (reached.get(`${place.kind} ${place.kind === 'attribute' ? place.where : ''}`.trim()) ?? 0) + 1);
      for (const [f, file] of hits) {
        if (!ledgerText.includes(f) && !isCatalogValue(catalog, f) && !catalog.optionLabels.has(f)) unread.push(`${route} ${place.kind} ${place.where}: "${f}" (${file})`);
      }
      const { html: changed, assets = {} } = place.write();
      const after = pageCopyLines(changed, { asset: (href) => assets[href] ?? builtAsset(href) });
      if (!after.some((l) => l.includes(CLAIM)) && markProblems(changed, catalog).bad.length === 0) silent.push(`${route} ${place.kind} ${place.where}: "${value.slice(0, 80)}"`);
    }
  }
  const summary = [...reached].sort().map(([k, n]) => `${k}: ${n}`).join(', ');
  for (const where of ['text', 'attribute placeholder', 'attribute data-quote-product', 'attribute alt', 'attribute aria-label', 'attribute meta description', 'jsonld', 'script']) {
    assert.ok(reached.has(where), `positive control: no source text reached ${where} (${summary})`);
  }
  console.log(`# places read, by kind: ${summary}`);
  console.log(`# places left out on purpose: ${[...exempt].sort().map(([k, n]) => `${k}: ${n}`).join(', ')}`);
  assert.deepEqual(unread, [], 'source text a page shows that is not in the ledger');
  assert.deepEqual(silent, [], `a claim written into these places changes neither the ledger nor a mark check`);
});
