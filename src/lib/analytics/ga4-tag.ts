// The Google Analytics 4 tag, on only when the build variable PUBLIC_GA4_ID holds a Measurement ID.
// Without it the head gets nothing: no gtag.js, no dataLayer, so no request ever leaves for Google
// and the conversion events (conversion-events.ts) find no `gtag` and do nothing.
// A value that is not a Measurement ID fails the build instead of shipping a broken tag unnoticed.
// The CSP (public/_headers, src/lib/http/security-headers.ts) already allows the GA4 hosts.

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
 * The head markup that loads gtag.js and configures the property, or '' without an ID. The ID is
 * checked by resolveGa4Id, so it holds only [A-Z0-9-] and is safe inside the URL and the script.
 */
export function ga4HeadHtml(id: string | null): string {
  if (!id) return '';
  const checked = resolveGa4Id(id);
  return [
    `<script async src="https://www.googletagmanager.com/gtag/js?id=${checked}"></script>`,
    `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${checked}');</script>`,
  ].join('\n');
}
