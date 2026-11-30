// Lead form endpoint (Formspree), read from the FORMSPREE_ENDPOINT env var at render time.
// Never hardcode the endpoint. Only an absolute http(s) URL is accepted: a bare form id or a
// URL without scheme would make the browser post the lead to this site and lose it.
// Returns null when unset or malformed; callers then disable the form instead of posting nowhere.

let warned = false;

export function getLeadEndpoint(): string | null {
  const raw = (import.meta.env.FORMSPREE_ENDPOINT ?? '').trim();
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    // fall through: unset or not a URL
  }
  if (!warned) {
    warned = true;
    console.error('[lead-endpoint] FORMSPREE_ENDPOINT is missing or not an absolute http(s) URL; lead forms are disabled.');
  }
  return null;
}
