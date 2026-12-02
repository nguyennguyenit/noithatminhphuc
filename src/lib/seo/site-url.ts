// Public origin of the site (Astro `site`) and canonical page URLs.
// Production is always https://www.noithatminhphuc.com. PUBLIC_SITE_URL exists only to measure
// a local build (Lighthouse against 127.0.0.1 needs same-origin canonicals); it is ignored in
// production (DEPLOY_ENV or VERCEL_ENV, see src/lib/deploy-env.ts) and refused unless it is an
// http loopback origin, so it can never point search engines at another host.

import { isProductionBuild } from '../deploy-env.ts';

export const PRODUCTION_SITE = 'https://www.noithatminhphuc.com';

const LOOPBACK_HOSTS: Record<string, true> = { '127.0.0.1': true, localhost: true, '[::1]': true };

export function resolveSiteUrl(env: Record<string, string | undefined>): string {
  const raw = env.PUBLIC_SITE_URL?.trim();
  if (isProductionBuild(env) || !raw) return PRODUCTION_SITE;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('PUBLIC_SITE_URL must be an http loopback origin such as http://127.0.0.1:4380');
  }
  if (url.protocol !== 'http:' || !Object.hasOwn(LOOPBACK_HOSTS, url.hostname)) {
    throw new Error('PUBLIC_SITE_URL must be an http loopback origin such as http://127.0.0.1:4380');
  }
  return url.origin;
}

/** Canonical URL of a page: its path on `site`, trailing slash, without query or hash. */
export function canonicalUrl(site: string, pathname: string): string {
  const path = pathname.split(/[?#]/)[0];
  return new URL(path.endsWith('/') ? path : `${path}/`, site).href;
}
