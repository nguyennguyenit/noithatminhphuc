// The one way this repo follows HTTP redirects: by hand, and only within one origin. A page answered
// by another origin proves nothing about the site being checked, so a chain that leaves the origin
// (the first URL included) is the error `cross-origin` and the other origin is never requested.
// Used by scripts/measure-price-to-live.mjs and the verify skill's link checker
// (.cursor/skills/verify-noithatminhphuc/lib/links.mjs); each brings its own transport and timeout.

export const MAX_REDIRECTS = 5;

export class RedirectError extends Error {
  /**
   * @param {'cross-origin' | 'too-many-redirects'} code
   * @param {{ url: URL, status: number }[]} chain  the requests made, in order
   * @param {URL} target  the URL that was not requested
   */
  constructor(code, chain, target) {
    super(`${code}: ${target.href} not requested${chain.length ? ` (after ${chain.map((h) => `${h.status} ${h.url.href}`).join(' -> ')})` : ''}`);
    this.name = 'RedirectError';
    this.code = code;
    this.chain = chain;
    this.target = target;
  }
}

/**
 * Requests `start`, then each 3xx Location, until an answer that is not a redirect (a 3xx without
 * Location counts as one). `get` makes exactly one request and must not follow redirects itself.
 *
 * @template R
 * @param {string | URL} start
 * @param {(url: URL) => Promise<{ status: number, location?: string | null, response?: R }>} get
 * @param {{ origin?: string, maxRedirects?: number }} [options]  origin defaults to the origin of start
 * @returns {Promise<{ url: URL, status: number, response: R | undefined, chain: { url: URL, status: number }[] }>}
 * @throws {RedirectError} code `cross-origin` or `too-many-redirects`
 */
export async function followSameOrigin(start, get, { origin, maxRedirects = MAX_REDIRECTS } = {}) {
  let url = new URL(start);
  const allowed = origin ?? url.origin;
  const chain = [];
  if (url.origin !== allowed) throw new RedirectError('cross-origin', chain, url);
  for (;;) {
    const { status, location, response } = await get(url);
    chain.push({ url, status });
    if (status < 300 || status >= 400 || !location) return { url, status, response, chain };
    const next = new URL(location, url);
    if (next.origin !== allowed) throw new RedirectError('cross-origin', chain, next);
    if (chain.length > maxRedirects) throw new RedirectError('too-many-redirects', chain, next);
    url = next;
  }
}
