// The strings of a script and of a stylesheet, for the visible-copy ledger
// (tests/helpers/copy-ledger.mjs): what a script may show (an element's textContent, a validation
// message, a dataset fallback) and what a style may show (content: "…") sit in their strings; their
// code (names, selectors, numbers) is not copy. Each string comes with `insertAt`, the offset just
// before its closing quote (tests/dist/copy-ledger-covers-old-guard.test.mjs writes into it).
import ts from 'typescript';

const jsMemo = new Map();

/**
 * Every string a script holds, in source order: string literals and the fixed parts of template
 * literals (`Gọi ${n} ngay` gives "Gọi " and " ngay"). Parsed with the TypeScript parser, so a
 * regular expression or a comment is never taken for a string. Memoized by source text.
 */
export function scriptStringSpans(source) {
  let out = jsMemo.get(source);
  if (out) return out;
  out = [];
  const file = ts.createSourceFile('inline.js', source, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS);
  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateTail(node)) out.push({ text: node.text, insertAt: node.getEnd() - 1 });
    else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node)) out.push({ text: node.text, insertAt: node.getEnd() - 2 });
    ts.forEachChild(node, visit);
  };
  visit(file);
  jsMemo.set(source, out);
  return out;
}

export const scriptStrings = (source) => scriptStringSpans(source).map((s) => s.text);

/**
 * Declarations whose strings are never shown: they name a font (font-family, an @font-face src, a
 * --font-* custom property) or describe a registered custom property (@property syntax). Every
 * other declaration's strings are copy: content, quotes, and any custom property (Tailwind's
 * content-['…'] lands in --tw-content).
 */
export const CSS_NOT_COPY = new Set(['font-family', 'src', 'syntax', 'font-feature-settings', 'font-variation-settings']);
const notCopyProperty = (prop) => CSS_NOT_COPY.has(prop) || prop.startsWith('--font-');

const unescapeCss = (s) => s
  .replace(/\\([0-9a-f]{1,6})[ \t\n]?/giu, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
  .replace(/\\\n/gu, '')
  .replace(/\\(.)/gu, '$1');

/**
 * Every string of a stylesheet (or of the declarations of a style attribute), with `copy` true when
 * it is the value (or part of the value) of a declaration other than the CSS_NOT_COPY ones and
 * outside url(); otherwise `why` says what it is: a selector ([data-x="y"]) or an at-rule prelude
 * (@charset "UTF-8"), a url(), a font name or @property syntax. A comment is not a string, and a
 * string is not a comment: `content: "/* … *\/"` is a string, scanned in one pass.
 */
export function cssStringSpans(css) {
  const out = [];
  let segment = '';
  let strings = [];
  const end = (closer) => {
    // A declaration ends with ; or } (a selector or an at-rule block with {).
    const prop = /^\s*(--[\w-]+|-?[a-z][\w-]*)\s*:/iu.exec(segment)?.[1]?.toLowerCase();
    const declaration = closer !== '{' && prop !== undefined;
    for (const s of strings) {
      const why = !declaration ? 'selector or at-rule prelude' : s.inUrl ? 'url()' : notCopyProperty(prop) ? `font name or @property syntax (${prop})` : null;
      out.push({ value: s.value, insertAt: s.insertAt, copy: why === null, why });
    }
    segment = '';
    strings = [];
  };
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '/' && css[i + 1] === '*') {
      const close = css.indexOf('*/', i + 2);
      i = close === -1 ? css.length : close + 1;
      segment += ' ';
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c) j += css[j] === '\\' ? 2 : 1;
      strings.push({ value: unescapeCss(css.slice(i + 1, j)), insertAt: j, inUrl: /url\(\s*$/iu.test(segment) });
      segment += '""';
      i = j;
    } else if (c === '{' || c === ';' || c === '}') end(c);
    else segment += c;
  }
  end(';');
  return out;
}

export const cssStrings = (css) => cssStringSpans(css).filter((s) => s.copy).map((s) => s.value);
