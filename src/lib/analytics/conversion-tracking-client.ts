// Browser side of the conversion events (conversion-events.ts), loaded on every page by
// BaseLayout: call and Zalo link clicks, the /lien-he/ form's first focus, and the two quote forms'
// submits. Events are sent only through trackConversion(), so they carry fixed values only and do
// nothing without the GA4 tag.
//
// The quote forms (when they post to Formspree, the endpoint the CSP lets fetch reach) are sent with
// fetch (Accept: application/json) so the site can see the lead
// endpoint's answer: `generate_lead` fires only when it says the lead was stored, never on the click
// (`quote_submit`), a repeated click while a request is in flight, or a page reload. When the answer
// is anything else (an error status, a network or CSP error, a body that is not `{ ok: true }`), the
// form is posted the classic way, as before this script existed, so the lead is never lost; the
// endpoint then shows its own page (captcha, errors). Without JavaScript the forms post as they
// always did. The cost of the fallback: an endpoint that stored the lead but answered otherwise, or a
// connection lost after delivery, gets the lead twice, which beats losing it. An endpoint that does
// not answer within LEAD_TIMEOUT_MS is treated the same way, so the form is never locked for good.
//
// What the visitor sent is the snapshot taken at the click, never the live form: while the request
// is in flight the form is inert (no typing), and whatever still changed it (the product opener of
// the quote dialog) cannot leak into the fallback post, which sends the snapshot, or be wiped by
// the reset after success, which happens only when the form still holds the snapshot.
import { QUOTE_FORM_IDS, leadAccepted, leadFetchAllowed, linkConversion, trackConversion, type LinkLocation, type QuoteFormId } from './conversion-events.ts';

function linkLocation(link: Element): LinkLocation {
  if (link.closest('#quote-dialog')) return 'quote_dialog';
  if (link.closest('header')) return 'header';
  if (link.closest('footer')) return 'footer';
  return 'main';
}

/** The form's text fields as the browser would post them (no file inputs on these forms). */
function formBody(form: HTMLFormElement): URLSearchParams {
  const body = new URLSearchParams();
  for (const [key, value] of new FormData(form)) {
    if (typeof value === 'string') body.append(key, value);
  }
  return body;
}

function sameBody(a: URLSearchParams, b: URLSearchParams): boolean {
  return a.toString() === b.toString();
}

/** The classic post of exactly `body` to `action`, through a throwaway form (the live form may have changed). */
function postSnapshot(form: HTMLFormElement, action: string, body: URLSearchParams): void {
  const doc = form.ownerDocument;
  const post = doc.createElement('form');
  post.method = 'POST';
  post.action = action;
  post.hidden = true;
  for (const [name, value] of body) {
    const input = doc.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    post.append(input);
  }
  doc.body.append(post);
  post.submit();
}

/** How long the form waits for the lead endpoint before it gives up and posts the classic way. */
export const LEAD_TIMEOUT_MS = 20_000;

async function postLead(action: string, body: URLSearchParams): Promise<boolean> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), LEAD_TIMEOUT_MS);
  try {
    const response = await fetch(action, { method: 'POST', body, headers: { Accept: 'application/json' }, signal: abort.signal });
    const answer: unknown = await response.json().catch(() => null);
    return leadAccepted(response.status, answer);
  } catch {
    // Network failure, a CSP block or the timeout: nothing confirmed the lead.
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** An analytics call never breaks the form: a `gtag` that throws is ignored. */
function track(...args: Parameters<typeof trackConversion>): void {
  try {
    trackConversion(...args);
  } catch {
    // Measurement is best effort; the lead matters more.
  }
}

const WHITESPACE_ONLY_MESSAGE = 'Vui lòng nhập thông tin, không chỉ khoảng trắng';

/** Native `required` accepts whitespace-only text; flag it so the browser blocks submit. UX only, not a server check. */
export function flagWhitespaceOnlyRequired(el: EventTarget | null): void {
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || !el.required) return;
  el.setCustomValidity(el.value.trim() ? '' : WHITESPACE_ONLY_MESSAGE);
}

function enhanceQuoteForm(form: HTMLFormElement, formId: QuoteFormId): void {
  const action = form.getAttribute('action');
  // No endpoint: the form is rendered disabled with a hotline notice, nothing to send. An endpoint
  // the CSP does not let fetch reach keeps the classic post (no success event then).
  if (!action || !leadFetchAllowed(action)) return;
  const sent = form.querySelector<HTMLElement>('[data-lead-sent]');
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  let inFlight = false;

  form.addEventListener('input', () => {
    if (sent) sent.hidden = true;
  });

  // `submit` fires only after the browser's own checks (required fields) pass.
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (inFlight) return;
    inFlight = true;
    const snapshot = formBody(form);
    form.inert = true;
    if (button) button.disabled = true;
    let accepted = false;
    try {
      track('quote_submit', { form_id: formId });
      accepted = await postLead(action, snapshot);
    } finally {
      inFlight = false;
      form.inert = false;
      if (button) button.disabled = false;
    }
    if (!accepted) {
      // Classic post of what was submitted; does not fire `submit` again.
      postSnapshot(form, action, snapshot);
      return;
    }
    track('generate_lead', { form_id: formId });
    // The lead is stored either way. A form changed since the click (a new product opened in the
    // dialog) holds the visitor's next request: leave it, and its confirmation, alone.
    if (!sameBody(formBody(form), snapshot)) return;
    form.reset();
    if (sent) sent.hidden = false;
  });
}

export function initConversionTracking(doc: Document): void {
  // Independent of leadFetchAllowed: both /lien-he/ and the quote dialog need this.
  doc.addEventListener('input', (event) => {
    flagWhitespaceOnlyRequired(event.target);
  });

  // QuoteDialog's own script opens the dialog on the same click (any `data-quote-open` element).
  const hasQuoteDialog = doc.getElementById('quote-dialog') instanceof HTMLDialogElement;
  doc.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (hasQuoteDialog && target?.closest('[data-quote-open]')) {
      track('quote_form_open', { form_id: 'quote-form' });
      return;
    }
    const link = target?.closest('a[href]') ?? null;
    const conversion = link ? linkConversion(link.getAttribute('href') ?? '') : null;
    if (link && conversion) track(conversion, { link_location: linkLocation(link) });
  });

  for (const formId of QUOTE_FORM_IDS) {
    const form = doc.getElementById(formId);
    if (form instanceof HTMLFormElement) enhanceQuoteForm(form, formId);
  }

  // /lien-he/ shows its form in the page: it "opens" when the visitor first focuses a field.
  doc.getElementById('contact-form')?.addEventListener(
    'focusin',
    () => {
      track('quote_form_open', { form_id: 'contact-form' });
    },
    { once: true },
  );
}
