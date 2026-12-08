// Reads public/_redirects and public/_headers (Cloudflare static-assets syntax) and answers
// which rule a request path hits, the way Cloudflare's asset worker does:
// - redirects: a static source (no `*`, no `:name`) matches the exact pathname and wins;
//   otherwise the first dynamic rule in file order. `*` matches any characters, including none
//   (so `/x/*` also matches `/x/`); `:name` matches one non-empty segment.
// - headers: every matching rule applies in file order; a repeated header is joined with ", ";
//   `! Name` drops what earlier rules attached.
// Docs: developers.cloudflare.com/workers/static-assets/redirects/ and .../headers/
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
export const REDIRECTS_FILE = path.join(REPO, 'public/_redirects');
export const HEADERS_FILE = path.join(REPO, 'public/_headers');

const isDynamic = (source) => source.includes('*') || /:[A-Za-z]\w*/.test(source);

function sourceRegExp(source) {
  const escaped = source.split('*').map((s) => s.replace(/[-/\\^$+?.()|[\]{}]/g, '\\$&')).join('(?<splat>.*)');
  return new RegExp(`^${escaped.replace(/:([A-Za-z]\w*)/g, '(?<$1>[^/]+)')}$`);
}

/** Every redirect line: { line, source, destination, status, raw }. Status stays null when the line omits it. */
export function parseRedirects(text = readFileSync(REDIRECTS_FILE, 'utf8')) {
  return text.split('\n').flatMap((raw, i) => {
    const t = raw.trim();
    if (!t || t.startsWith('#')) return [];
    const [source, destination, code, ...extra] = t.split(/\s+/);
    if (!destination || extra.length) throw new Error(`_redirects line ${i + 1}: expected "source destination [code]": ${raw}`);
    return [{ line: i + 1, source, destination, status: code === undefined ? null : Number(code), raw }];
  });
}

/** The redirect Cloudflare applies to `pathname`, or null. */
export function redirectFor(pathname, rules = parseRedirects()) {
  const stat = rules.find((r) => !isDynamic(r.source) && r.source === pathname);
  if (stat) return stat;
  return rules.find((r) => isDynamic(r.source) && sourceRegExp(r.source).test(pathname)) ?? null;
}

/** Where Cloudflare sends `pathname` (`:name` and `:splat` of the destination filled in), or null. */
export function locationFor(pathname, rules = parseRedirects()) {
  const rule = redirectFor(pathname, rules);
  if (!rule) return null;
  const groups = sourceRegExp(rule.source).exec(pathname).groups ?? {};
  return rule.destination.replace(/:([A-Za-z]\w*)/g, (m, name) => groups[name] ?? m);
}

/** Header blocks in file order: [{ line, pattern, set: [[name, value]], detach: [name] }]. */
export function parseHeaders(text = readFileSync(HEADERS_FILE, 'utf8')) {
  const rules = [];
  text.split('\n').forEach((raw, i) => {
    if (!raw.trim() || raw.trim().startsWith('#')) return;
    if (!/^\s/.test(raw)) {
      rules.push({ line: i + 1, pattern: raw.trim(), set: [], detach: [] });
      return;
    }
    const rule = rules.at(-1);
    if (!rule) throw new Error(`_headers line ${i + 1}: header outside a rule`);
    const t = raw.trim();
    if (t.startsWith('! ')) rule.detach.push(t.slice(2).trim().toLowerCase());
    else {
      const at = t.indexOf(':');
      if (at < 1) throw new Error(`_headers line ${i + 1}: expected "Name: value"`);
      rule.set.push([t.slice(0, at).trim().toLowerCase(), t.slice(at + 1).trim()]);
    }
  });
  return rules;
}

/** The Content-Security-Policy `_headers` attaches to `pathname`: the raw value and { directive: [sources] }. */
export function cspFor(pathname = '/', rules = parseHeaders()) {
  const csp = headersFor(pathname, rules)['content-security-policy'];
  const directives = Object.fromEntries(
    (csp ?? '').split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
      const [name, ...values] = d.split(/\s+/);
      return [name, values];
    }),
  );
  return { csp, directives };
}

/** Headers `_headers` attaches to `pathname` (lower-case names). */
export function headersFor(pathname, rules = parseHeaders()) {
  const out = {};
  for (const rule of rules) {
    if (!sourceRegExp(rule.pattern).test(pathname)) continue;
    for (const name of rule.detach) delete out[name];
    for (const [name, value] of rule.set) out[name] = name in out ? `${out[name]}, ${value}` : value;
  }
  return out;
}
