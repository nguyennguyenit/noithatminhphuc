// Security headers for responses the Worker renders (/lien-he, /api/*). Static files get theirs
// from public/_headers; Cloudflare applies that file only to static assets, never to a Worker
// response, so src/middleware.ts adds these. They must equal what public/_headers attaches to
// those paths: tests/security-headers.test.mjs reads the file (tests/helpers/cloudflare-rules.mjs)
// and fails on any difference, so change both together. Why each connect-src host is there: the
// comment at the top of public/_headers.
export const SECURITY_HEADERS: ReadonlyArray<readonly [name: string, value: string]> = [
  ['X-Content-Type-Options', 'nosniff'],
  ['X-Frame-Options', 'DENY'],
  ['X-XSS-Protection', '1; mode=block'],
  [
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://content.pancake.vn https://*.google-analytics.com https://www.googletagmanager.com; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://formspree.io; frame-ancestors 'none';",
  ],
];

/** Adds each header the response does not already set (a route's own value wins). */
export function withSecurityHeaders(response: Response): Response {
  const missing = SECURITY_HEADERS.filter(([name]) => !response.headers.has(name));
  if (missing.length === 0) return response;
  try {
    for (const [name, value] of missing) response.headers.set(name, value);
    return response;
  } catch {
    // Immutable headers (Response.redirect, a fetched response): copy, then set.
    const copy = new Response(response.body, response);
    for (const [name, value] of missing) copy.headers.set(name, value);
    return copy;
  }
}
