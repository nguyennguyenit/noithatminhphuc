// Worker responses (pages rendered on demand: /lien-he, and /api/*):
// - the slash-less URL of an on-demand page answers 301 to its canonical form, query string kept
//   (src/lib/http/trailing-slash-redirect.ts), since public/_redirects covers static files only;
// - security headers, see src/lib/http/security-headers.ts.
// Prerendered pages are static files: their redirects and headers come from public/_redirects and
// public/_headers, so they are skipped here. `astro dev` gets the redirect but no added headers
// (unchanged dev behavior).
import { defineMiddleware } from 'astro:middleware';
import { withSecurityHeaders } from './lib/http/security-headers.ts';
import { trailingSlashLocation } from './lib/http/trailing-slash-redirect.ts';

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) return next();
  const location = trailingSlashLocation(context.url);
  const response = location ? new Response(null, { status: 301, headers: { Location: location } }) : await next();
  return import.meta.env.DEV ? response : withSecurityHeaders(response);
});
