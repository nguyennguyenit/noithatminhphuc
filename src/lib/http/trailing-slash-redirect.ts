// Pages are canonical with a trailing slash. public/_redirects sends the slash-less URL of each
// static page to it, but Cloudflare applies that file to static assets only, so a page the Worker
// renders on demand (/lien-he) would answer both forms with 200. src/middleware.ts uses this to
// answer the slash-less form with a single 301 instead.
//
// Never redirected: a path that already ends with "/", the /api/* endpoints (the POS webhook and
// manual cron calls do not follow redirects), a path whose last segment holds a dot (a file such
// as /robots.txt), and a path starting with "//" (as a Location it would name another host).

/** Location (path with the slash added, query string kept) for `url`, or null when it is canonical or exempt. */
export function trailingSlashLocation(url: URL): string | null {
  const { pathname, search } = url;
  if (pathname.endsWith('/') || pathname.startsWith('//')) return null;
  if (pathname === '/api' || pathname.startsWith('/api/')) return null;
  if (pathname.slice(pathname.lastIndexOf('/') + 1).includes('.')) return null;
  return `${pathname}/${search}`;
}
