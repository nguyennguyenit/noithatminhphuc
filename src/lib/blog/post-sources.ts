// The "Nguồn tham khảo" list under a blog post: each cited URL of `sources` (never
// `priceSurveySources`), shown as its address so the post names no title the writer did not check.
// A page of the site itself is a plain link; any other host is an outside citation, opened in a
// new tab and marked nofollow (the post cites it, the site does not vouch for it).
import { PRODUCTION_SITE } from '../seo/site-url.ts';

export interface PostSourceLink {
  href: string;
  /** Host (without "www.") and path, decoded, without the trailing slash. */
  label: string;
  external: boolean;
}

/** Host and path of `url` as a reader would type it: "elara.vn/kich-thuoc-ghe-bar". */
export function sourceLabel(url: string): string {
  const { hostname, pathname, search } = new URL(url);
  let path = pathname;
  try {
    path = decodeURI(pathname);
  } catch {
    // A malformed escape stays as written: the address is still the one the post cites.
  }
  return `${hostname.replace(/^www\./, '')}${path}${search}`.replace(/\/$/, '');
}

/** The cited sources of a post as links; `site` is the build's origin (Astro `site`). */
export function postSourceLinks(sources: readonly string[], site: string): PostSourceLink[] {
  const ownHosts = new Set([new URL(PRODUCTION_SITE).hostname, new URL(site).hostname]);
  return sources.map((href) => ({ href, label: sourceLabel(href), external: !ownHosts.has(new URL(href).hostname) }));
}
