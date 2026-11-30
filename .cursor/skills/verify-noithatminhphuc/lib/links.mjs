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

// Follow redirects manually so the chain is evidence (e.g. 302 -> /404 -> 404).
export async function resolvePath(request, p) {
  const chain = [];
  let url = new URL(p, BASE_URL).toString();
  for (let i = 0; i < 6; i++) {
    const r = await request.get(url, { maxRedirects: 0, failOnStatusCode: false, timeout: 60000 });
    chain.push({ url: pathOf(url), status: r.status() });
    const loc = r.headers().location;
    if (r.status() >= 300 && r.status() < 400 && loc) {
      url = new URL(loc, url).toString();
      continue;
    }
    break;
  }
  const last = chain[chain.length - 1];
  const finalPath = new URL(last.url, BASE_URL).pathname;
  return { chain, finalStatus: last.status, finalPath, ok: last.status === 200 && finalPath !== '/404' };
}
