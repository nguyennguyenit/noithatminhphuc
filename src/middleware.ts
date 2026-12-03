// Security headers on responses the Worker renders on demand (/lien-he, /api/*); see
// src/lib/http/security-headers.ts. Prerendered pages are static files: their headers come from
// public/_headers, so they are skipped here, as is `astro dev` (unchanged dev behavior).
// No redirect here: no rule of public/_redirects matches an on-demand path
// (tests/security-headers.test.mjs). Add one only if such a rule appears.
import { defineMiddleware } from 'astro:middleware';
import { withSecurityHeaders } from './lib/http/security-headers.ts';

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  if (import.meta.env.DEV || context.isPrerendered) return response;
  return withSecurityHeaders(response);
});
