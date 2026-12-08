// GA4 conversion events and the only parameters they may carry. Every event the site sends goes
// through sendConversion(), which keeps a parameter only when its key is listed for that event and
// its value is one of the fixed values below, so nothing a visitor typed (name, phone, email,
// message, product note) can reach Google, whatever a caller passes. Page URLs carry no form data:
// both lead forms post with method POST.
// Without the GA4 tag (PUBLIC_GA4_ID unset) there is no `gtag` and every call is a no-op.

/** Where a call or Zalo link sits: the header, the footer, the quote dialog, or the page body. */
export const LINK_LOCATIONS = ['header', 'footer', 'quote_dialog', 'main'] as const;
/** The two quote forms: the dialog on every page and the form on /lien-he/. */
export const QUOTE_FORM_IDS = ['quote-form', 'contact-form'] as const;

export type LinkLocation = (typeof LINK_LOCATIONS)[number];
export type QuoteFormId = (typeof QUOTE_FORM_IDS)[number];

/**
 * Event name -> allowed parameter -> allowed values.
 * - click_call: a tel: link was clicked.
 * - click_zalo: a zalo.me link was clicked (the site links no other chat channel).
 * - quote_form_open: the quote dialog opened, or the /lien-he/ form got its first focus.
 * - quote_submit: a quote form passed the browser's checks and is being sent (the click, not the lead).
 * - generate_lead: the lead endpoint answered that it stored the quote request (the real conversion).
 */
export const CONVERSION_EVENTS = {
  click_call: { link_location: LINK_LOCATIONS },
  click_zalo: { link_location: LINK_LOCATIONS },
  quote_form_open: { form_id: QUOTE_FORM_IDS },
  quote_submit: { form_id: QUOTE_FORM_IDS },
  generate_lead: { form_id: QUOTE_FORM_IDS },
} as const satisfies Record<string, Record<string, readonly string[]>>;

export type ConversionEvent = keyof typeof CONVERSION_EVENTS;
export type ConversionParams = Record<string, string>;

/**
 * The parameters of `params` that `event` allows, with an allowed value; null for an unknown event.
 * Anything else (other keys, free text, objects) is dropped.
 */
export function sanitizeConversionParams(event: string, params: unknown): ConversionParams | null {
  if (!Object.hasOwn(CONVERSION_EVENTS, event)) return null;
  const allowed: Record<string, readonly string[]> = CONVERSION_EVENTS[event as ConversionEvent];
  const out: ConversionParams = {};
  if (typeof params !== 'object' || params === null) return out;
  for (const [key, values] of Object.entries(allowed)) {
    const value: unknown = Object.hasOwn(params, key) ? (params as Record<string, unknown>)[key] : undefined;
    if (typeof value === 'string' && values.includes(value)) out[key] = value;
  }
  return out;
}

/**
 * Sends one event through `gtag` when it is a function (the GA4 tag is on); does nothing otherwise.
 * Returns whether an event was sent.
 */
export function sendConversion(gtag: unknown, event: ConversionEvent, params: Record<string, string>): boolean {
  if (typeof gtag !== 'function') return false;
  const clean = sanitizeConversionParams(event, params);
  if (!clean) return false;
  gtag('event', event, clean);
  return true;
}

/** sendConversion() with the page's own `gtag` (defined by the GA4 head snippet, if any). */
export function trackConversion(event: ConversionEvent, params: Record<string, string>): boolean {
  return sendConversion((globalThis as { gtag?: unknown }).gtag, event, params);
}

/** The event a link's href stands for: a call, a Zalo chat, or none. */
export function linkConversion(href: string): 'click_call' | 'click_zalo' | null {
  const value = href.trim().toLowerCase();
  if (value.startsWith('tel:')) return 'click_call';
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  return url.protocol === 'https:' && url.hostname === 'zalo.me' ? 'click_zalo' : null;
}

/** The lead endpoint origin the CSP connect-src allows (public/_headers): Formspree. */
export const FETCH_LEAD_ORIGIN = 'https://formspree.io';

/**
 * Whether a form action may be sent with fetch: only on the origin the CSP allows. Any other
 * endpoint (a local mock, another provider) keeps the classic post, which the CSP does not limit,
 * instead of a fetch the browser would block.
 */
export function leadFetchAllowed(action: string): boolean {
  try {
    return new URL(action).origin === FETCH_LEAD_ORIGIN;
  } catch {
    return false;
  }
}

/**
 * Whether the lead endpoint stored the request: a 2xx answer whose JSON body says `ok: true`
 * (Formspree's answer to a request sent with `Accept: application/json`). Anything else, an
 * error status, an HTML page or a body that is not `{ ok: true }`, is not a lead.
 */
export function leadAccepted(status: number, body: unknown): boolean {
  return status >= 200 && status < 300 && typeof body === 'object' && body !== null && (body as { ok?: unknown }).ok === true;
}
