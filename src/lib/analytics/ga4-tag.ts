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
export function urlCleanersJs(paths: readonly string[]): string {
  // "<" escaped like JSON-LD, so no value can close the inline <script>.
  const known = JSON.stringify(paths).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return String.raw`(function(known){var OTHER=${JSON.stringify(OTHER_PATH)};var KEYS=${JSON.stringify(UTM_KEYS)};function parse(raw){var u;try{u=new URL(raw);}catch(e){return null;}return u.protocol==='http:'||u.protocol==='https:'?u:null;}function route(p){if(p.charAt(p.length-1)!=='/')p+='/';return known.indexOf(p)<0?OTHER:p;}function utm(u){var keep=[];KEYS.forEach(function(k){var v=u.searchParams.get(k);if(v!==null&&/^[a-z0-9_-]{1,40}$/.test(v)&&v.replace(/\D/g,'').length<7)keep.push(k+'='+v);});return keep.length?'?'+keep.join('&'):'';}return{location:function(raw){var u=parse(raw);return u?u.origin+route(u.pathname)+utm(u):'';},referrer:function(raw){var u=parse(raw);if(!u)return '';if(u.origin===location.origin)return u.origin+route(u.pathname);return /^[a-z0-9.-]{1,100}$/.test(u.hostname)?(u.hostname.replace(/\D/g,'').length<7?u.protocol+'//'+u.hostname+'/':'(khac)'):'';}};})(${known})`;
}

/**
 * The head markup that loads gtag.js and configures the property, or '' without an ID. The ID is
 * checked by resolveGa4Id, so it holds only [A-Z0-9-] and is safe inside the URL and the script.
 * `paths`: the routes of the site the config may report (site-paths.ts); with none, every path is
 * reported as "/(khac)".
 */
export function ga4HeadHtml(id: string | null, paths: readonly string[] = []): string {
  if (!id) return '';
  const checked = resolveGa4Id(id);
  return [
    `<script async src="https://www.googletagmanager.com/gtag/js?id=${checked}"></script>`,
    `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());(function(c){gtag('config','${checked}',{page_location:c.location(location.href),page_referrer:c.referrer(document.referrer)});})(${urlCleanersJs(paths)});</script>`,
  ].join('\n');
}
