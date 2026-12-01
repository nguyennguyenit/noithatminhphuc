// Link inventory and HTTP resolution against the local dev server.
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

// Follow same-origin redirects manually so the chain is evidence (e.g. 302 -> /404 -> 404).
// Stop before requesting a different origin: that hop is not an in-site 200.
export async function resolvePath(request, p) {
  const origin = new URL(BASE_URL).origin;
  const chain = [];
  let url = new URL(p, BASE_URL).toString();
  for (let i = 0; i < 6; i++) {
    const current = new URL(url);
    if (current.origin !== origin) {
      chain.push({ url: current.toString(), status: null, offOrigin: true });
      return { chain, finalStatus: chain.at(-2)?.status ?? 0, finalPath: new URL(chain.at(-2)?.url || p, BASE_URL).pathname, ok: false, offOrigin: true };
    }
    const r = await request.get(url, { maxRedirects: 0, failOnStatusCode: false, timeout: 60000 });
    chain.push({ url: pathOf(url), status: r.status() });
    const loc = r.headers().location;
    if (r.status() >= 300 && r.status() < 400 && loc) {
      const next = new URL(loc, url);
      if (next.origin !== origin) {
        chain.push({ url: next.toString(), status: null, offOrigin: true });
        return { chain, finalStatus: r.status(), finalPath: current.pathname, ok: false, offOrigin: true };
      }
      url = next.toString();
      continue;
    }
    break;
  }
  const last = chain[chain.length - 1];
  const finalPath = new URL(last.url, BASE_URL).pathname;
  return { chain, finalStatus: last.status, finalPath, ok: last.status === 200 && finalPath !== '/404' };
}
