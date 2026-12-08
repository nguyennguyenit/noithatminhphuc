// The Google Analytics 4 tag, on only when the build variable PUBLIC_GA4_ID holds a Measurement ID.
// Without it the head gets nothing: no gtag.js, no dataLayer, so no request ever leaves for Google
// and the conversion events (conversion-events.ts) find no `gtag` and do nothing.
// A value that is not a Measurement ID fails the build instead of shipping a broken tag unnoticed.
// The CSP (public/_headers, src/lib/http/security-headers.ts) already allows the GA4 hosts.
//
// GA4 measures `page_location` and `page_referrer` (the full URL, query included) on every hit
// unless the config sets them. A link someone shared or an ad may carry a phone number or an email
// in its query, so the config sets both from a cleaned URL: origin and path, plus the campaign
// parameters (utm_*) whose value does not look personal. The config parameters apply to every hit
// of the page, the automatic page_view and the conversion events alike.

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

/**
 * Browser-side source of the URL cleaner (a function expression, run inside the inline script, so
 * it is a string and tests run exactly this text). Returns '' for a missing or non-http(s) URL.
 * A utm_* value is kept only as a short word-like token: no "@" or other symbol, no run of 7+ digits.
 */
export const CLEAN_PAGE_URL_JS = String.raw`function(raw){var u;try{u=new URL(raw);}catch(e){return '';}if(u.protocol!=='http:'&&u.protocol!=='https:')return '';var keep=[];u.searchParams.forEach(function(v,k){if(/^utm_(source|medium|campaign|term|content|id)$/.test(k)&&/^[A-Za-z0-9_.+ -]{1,100}$/.test(v)&&!/\d{7,}/.test(v))keep.push(k+'='+encodeURIComponent(v));});return u.origin+u.pathname+(keep.length?'?'+keep.join('&'):'');}`;

/**
 * The head markup that loads gtag.js and configures the property, or '' without an ID. The ID is
 * checked by resolveGa4Id, so it holds only [A-Z0-9-] and is safe inside the URL and the script.
 */
export function ga4HeadHtml(id: string | null): string {
  if (!id) return '';
  const checked = resolveGa4Id(id);
  return [
    `<script async src="https://www.googletagmanager.com/gtag/js?id=${checked}"></script>`,
    `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());(function(clean){gtag('config','${checked}',{page_location:clean(location.href),page_referrer:clean(document.referrer)});})(${CLEAN_PAGE_URL_JS});</script>`,
  ].join('\n');
}
