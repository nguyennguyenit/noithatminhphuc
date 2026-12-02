// Security headers on responses the Worker renders on demand (/lien-he, /api/*); see
// src/lib/http/security-headers.ts. Prerendered pages are static files: their headers come from
// the static header config, so they are skipped here, as is `astro dev` (unchanged dev behavior).
// No on-demand route needs a redirect today: the 301s cover static paths only and live in the
// static redirect config. Add one here only for an on-demand path.
import { defineMiddleware } from 'astro:middleware';
import { withSecurityHeaders } from './lib/http/security-headers.ts';

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  if (import.meta.env.DEV || context.isPrerendered) return response;
  return withSecurityHeaders(response);
});
