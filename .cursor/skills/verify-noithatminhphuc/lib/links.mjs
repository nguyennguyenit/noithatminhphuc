// Link inventory and HTTP resolution against the local dev server.
import { RedirectError, followSameOrigin } from '../../../../scripts/lib/follow-same-origin.mjs';
import { BASE_URL } from './config.mjs';

// All anchors on the page with the region a user sees them in.
export async function collectLinks(page) {
  return page.$$eval('a[href]', (anchors) =>
    anchors.map((a) => {
      const region = a.closest('#mobile-menu') ? 'mobile-menu'
        : a.closest('header') ? 'header'
        : a.closest('footer') ? 'footer'
        : 'main';
      const text = (a.innerText || a.getAttribute('aria-label') || a.querySelector('img')?.alt || '').replace(/\s+/g, ' ').trim();
      return { href: a.getAttribute('href'), abs: a.href, text, region };
    }),
  );
}

export function isInternal(abs) {
  try {
    const u = new URL(abs);
    return u.origin === new URL(BASE_URL).origin;
  } catch {
    return false;
  }
}

export function pathOf(abs) {
  const u = new URL(abs);
  return u.pathname + u.search;
}

// Follow redirects by hand (scripts/lib/follow-same-origin.mjs) so the chain is evidence
// (e.g. 302 -> /404 -> 404). A hop to another origin is never requested: it is not an in-site 200,
// and the result carries error `cross-origin` (or `too-many-redirects`) with that hop's status null.
export async function resolvePath(request, p) {
  const get = async (url) => {
    const r = await request.get(url.href, { maxRedirects: 0, failOnStatusCode: false, timeout: 60000 });
    return { status: r.status(), location: r.headers().location };
  };
  const hops = (requested) => requested.map((h) => ({ url: pathOf(h.url.href), status: h.status }));
  try {
    const { url, status, chain } = await followSameOrigin(new URL(p, BASE_URL), get, { origin: new URL(BASE_URL).origin });
    return { chain: hops(chain), finalStatus: status, finalPath: url.pathname, ok: status === 200 && url.pathname !== '/404' };
  } catch (err) {
    if (!(err instanceof RedirectError)) throw err;
    const last = err.chain.at(-1);
    return {
      chain: [...hops(err.chain), { url: err.target.href, status: null }],
      finalStatus: last?.status ?? 0,
      finalPath: (last?.url ?? new URL(p, BASE_URL)).pathname,
      ok: false,
      error: err.code,
    };
  }
}
