import type { SiteRoutes } from './site-paths.ts';
// The Google Analytics 4 tag, on only when the build variable PUBLIC_GA4_ID holds a Measurement ID.
// Without it the head gets nothing: no gtag.js, no dataLayer, so no request ever leaves for Google
// and the conversion events (conversion-events.ts) find no `gtag` and do nothing.
// A value that is not a Measurement ID fails the build instead of shipping a broken tag unnoticed.
// The CSP (public/_headers, src/lib/http/security-headers.ts) already allows the GA4 hosts.
//
// GA4 measures `page_location` and `page_referrer` (the full URL, query included) on every hit
// unless the config sets them. A link someone shared or an ad may carry a phone number or an email
// in its query or its path, so the config sets both, and sends only what is known to be clean (an
// allowlist, not a filter that tries to spot personal data):
// - page_location: the origin, the path when it is a route of the site (site-paths.ts, else
//   "/(khac)"), and only utm_source, utm_medium and utm_campaign, each only when its value is a short
//   lowercase code. No other query parameter, no hash.
// - page_referrer: from another site, only its host (https://host/); from this site, the route as
//   above without a query. Never a path, query, port or credentials of another site.
// The config parameters apply to every hit of the page, the automatic page_view and the conversion
// events alike.

/** A GA4 web stream Measurement ID: "G-" then letters and digits, as Google shows it. */
const MEASUREMENT_ID = /^G-[A-Z0-9]{4,20}$/;

/** The Measurement ID from the raw variable: null when unset or blank; throws when malformed. */
export function resolveGa4Id(raw: string | undefined): string | null {
  const id = (raw ?? '').trim();
  if (!id) return null;
  if (!MEASUREMENT_ID.test(id)) {
    throw new Error(`PUBLIC_GA4_ID "${id}" is not a GA4 Measurement ID (expected G-XXXXXXXXXX); unset it or fix it`);
  }
  return id;
}

/** Where a path that is not a route of the site is reported. */
export const OTHER_PATH = '/(khac)';

/** The only query parameters sent. A value is sent only as a short lowercase code with fewer than 7 digits (a phone number has more, however it is written). */
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'] as const;

/**
 * Browser-side source of the URL cleaners: an expression (run inside the inline script, so it is a
 * string and tests run exactly this text) that evaluates to `{ location, referrer }`, two functions
 * from a raw URL to what the config sends ('' for a missing or non-http(s) URL). `paths` is the
 * route list, each route written /x/ (site-paths.ts).
 */
const escapeJson = (value: unknown): string =>
  JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export function urlCleanersJs(routes: SiteRoutes): string {
  // "<" escaped like JSON-LD, so no value can close the inline <script>.
  const known = escapeJson(routes.exact);
  const dynamic = escapeJson(routes.dynamic);
  return String.raw`(function(known,dyn){var OTHER=${JSON.stringify(OTHER_PATH)};var KEYS=${JSON.stringify(UTM_KEYS)};function parse(raw){var u;try{u=new URL(raw);}catch(e){return null;}return u.protocol==='http:'||u.protocol==='https:'?u:null;}function norm(p){return p.charAt(p.length-1)!=='/'?p+'/':p;}function route(p){p=norm(p);return known.indexOf(p)<0?OTHER:p;}function refRoute(p){p=norm(p);for(var i=0;i<dyn.length;i++){if(dyn[i].paths.indexOf(p)>=0)return dyn[i].pattern;}return known.indexOf(p)<0?OTHER:p;}function fewDigits(s){return s.replace(/\D/g,'').length<7;}function utm(u){var keep=[];KEYS.forEach(function(k){var v=u.searchParams.get(k);if(v!==null&&/^[a-z0-9_-]{1,40}$/.test(v)&&fewDigits(v))keep.push(k+'='+v);});return keep.length?'?'+keep.join('&'):'';}return{location:function(raw){var u=parse(raw);return u?u.origin+route(u.pathname)+utm(u):'';},referrer:function(raw){var u=parse(raw);if(!u)return '';if(u.origin===location.origin)return u.origin+refRoute(u.pathname);if(!/^[a-z0-9.-]{1,100}$/.test(u.hostname))return '';return fewDigits(u.hostname)?u.protocol+'//'+u.hostname+'/':'(khac)';}};})(${known},${dynamic})`;
}

/**
 * The head markup that loads gtag.js and configures the property, or '' without an ID. The ID is
 * checked by resolveGa4Id, so it holds only [A-Z0-9-] and is safe inside the URL and the script.
 * `routes`: the routes of the site the config may report (site-paths.ts): exact routes, and the
 * dynamic ones (product, blog) that an internal referrer reports as their pattern. With none, every
 * path is reported as "/(khac)".
 */
export function ga4HeadHtml(id: string | null, routes: SiteRoutes = { exact: [], dynamic: [] }): string {
  if (!id) return '';
  const checked = resolveGa4Id(id);
  return [
    `<script async src="https://www.googletagmanager.com/gtag/js?id=${checked}"></script>`,
    `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());(function(c){gtag('config','${checked}',{page_location:c.location(location.href),page_referrer:c.referrer(document.referrer)});})(${urlCleanersJs(routes)});</script>`,
  ].join('\n');
}
