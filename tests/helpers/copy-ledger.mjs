// The visible-copy ledger: every distinct line of text the built pages show, one per line, sorted
// by code point. tests/dist/copy-ledger.test.mjs compares the ledger of the current build with the
// committed tests/copy-ledger.txt; `pnpm copy:accept` (scripts/copy-accept.mjs) rewrites that file.
// Both read the build through builtCopyByRoute() in tests/dist/dist-helpers.mjs, which calls this.
//
// What is a line:
// - Body text, grouped as it reads: an element with text of its own (a non-blank text node child)
//   is one line together with its inline descendants (a, span, strong, em, ...), so a sentence
//   beside a link in one <p> is read whole: "Có show room. Liên hệ". Any other child element (p,
//   li, div, h2, button, td, ...), and every child of an element without text of its own (a flex
//   column of links and spans), starts lines of its own.
// - The page <title> and meta description, prefixed `title: ` and `meta description: `.
// - Not copy: script, style, noscript, template, svg and comments.
// Normalized: NFC, every run of whitespace (incl. no-break space) collapsed to one space, trimmed.
//
// Left out on purpose:
// - An element marked data-catalog, with everything inside it: model names, prices, option labels
//   and model counts come from the catalog (src/data/catalog-snapshot.json, the model map), so a
//   price refresh never touches the ledger. Inside a line it becomes CATALOG_PLACEHOLDER
//   ("Hiển thị [catalog] mẫu"); a line with nothing but placeholders is dropped. A marked <title>
//   or meta description is dropped whole.
// - Inside an element with data-catalog-value="V", the text V becomes CATALOG_PLACEHOLDER; with
//   data-build-year="Y" (the footer's ©), Y becomes BUILD_YEAR_PLACEHOLDER. These mark a value
//   inside running text without wrapping it in an element of its own, which would split the text
//   run and move glyphs by a subpixel (measured: ~190 pixels per page).
import { parse } from 'node-html-parser';

export const LEDGER_FILE = 'tests/copy-ledger.txt';
export const CATALOG_PLACEHOLDER = '[catalog]';
export const BUILD_YEAR_PLACEHOLDER = '[năm build]';

const SKIPPED = new Set(['script', 'style', 'noscript', 'template', 'svg', 'head']);
// Phrasing elements: their text continues the line of the block around them.
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'label', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr']);

const normalize = (text) => text.normalize('NFC').replace(/\s+/gu, ' ').trim();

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

const tagOf = (el) => el.rawTagName?.toLowerCase() ?? '';

function addLine(lines, raw, subs) {
  const line = normalize(substitute(raw, subs));
  if (line && normalize(line.split(CATALOG_PLACEHOLDER).join(' '))) lines.add(line);
}

const hasOwnText = (el) => el.childNodes.some((n) => n.nodeType === 3 && n.text.trim() !== '');
const collapse = (text) => text.normalize('NFC').replace(/\s+/gu, ' ');

/** `subs` plus the value substitutions `el` declares: [[value, placeholder], ...]. */
function subsOf(el, subs = []) {
  const own = [['data-catalog-value', CATALOG_PLACEHOLDER], ['data-build-year', BUILD_YEAR_PLACEHOLDER]]
    .map(([attr, placeholder]) => [normalize(el.getAttribute(attr) ?? ''), placeholder])
    .filter(([value]) => value !== '');
  return own.length ? [...subs, ...own] : subs;
}

const substitute = (text, subs) => subs.reduce((t, [value, placeholder]) => t.split(value).join(placeholder), collapse(text));

/** Adds the lines of element `el` (and of every element inside it) to `lines`. */
function readBlock(el, lines, inherited = []) {
  const subs = subsOf(el, inherited);
  let buf = '';
  const flush = () => {
    addLine(lines, buf, subs);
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
        const own = subsOf(child);
        if (own.length === 0) walk(child, true);
        else {
          const before = buf;
          buf = '';
          walk(child, true);
          buf = before + substitute(buf, own);
        }
      } else {
        flush();
        readBlock(child, lines, subs);
      }
    }
  };
  walk(el, hasOwnText(el));
  flush();
}

function sorted(set) {
  return [...set].sort(compareCodePoints);
}

/** The distinct copy lines of one HTML document (or fragment), sorted by code point. */
export function pageCopyLines(html) {
  const root = parse(html, { comment: false });
  const lines = new Set();
  const title = root.querySelector('title');
  if (title && !title.hasAttribute('data-catalog') && normalize(title.text)) addLine(lines, `title: ${title.text}`, []);
  const meta = root.querySelector('meta[name="description"]');
  const description = meta?.getAttribute('content') ?? '';
  if (meta && !meta.hasAttribute('data-catalog') && normalize(description)) addLine(lines, `meta description: ${description}`, []);
  readBlock(root.querySelector('body') ?? root, lines);
  return sorted(lines);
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
