// Reads vercel.json `redirects` and answers where a request path goes, the way Vercel does: each
// source compiles with path-to-regexp in strict mode (no optional trailing slash, checked against
// @vercel/routing-utils getTransformedRoutes): `:name` is one segment, `:name+` one or more,
// `:name*` zero or more; the first matching entry in array order wins.
import { readFileSync } from 'node:fs';

export const vercelRedirects = () => JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')).redirects;

function sourceRegExp(source) {
  const re = source
    .replace(/[.]/g, '\\.')
    .replace(/\/:(\w+)\+/g, '(?:/(?<$1>[^/]+(?:/[^/]+)*))')
    .replace(/\/:(\w+)\*/g, '(?:/(?<$1>[^/]+(?:/[^/]+)*))?')
    .replace(/:(\w+)/g, '(?<$1>[^/]+)');
  return new RegExp(`^${re}$`);
}

/** Where vercel.json sends `pathname` (`:name` of the destination filled in), or null. */
export function vercelLocation(pathname, redirects = vercelRedirects()) {
  for (const r of redirects) {
    const m = sourceRegExp(r.source).exec(pathname);
    if (m) return r.destination.replace(/:(\w+)/g, (s, name) => m.groups?.[name] ?? s);
  }
  return null;
}
