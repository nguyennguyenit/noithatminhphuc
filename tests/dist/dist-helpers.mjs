// Shared reading of the static build output (STATIC_DIR, tests/helpers/build-output.mjs) for tests/dist.
// Every dist test file calls assertFreshBuild() first: a missing or stale build fails the run
// instead of silently checking an old output. Run: pnpm build && pnpm test:dist
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { CONFIG_FILE, OUTPUT_DIR, STATIC_DIR, assetsIgnore, isAsset } from '../helpers/build-output.mjs';
import { pageCopyLines } from '../helpers/copy-ledger.mjs';
import { renderOnDemandPages } from '../helpers/render-on-demand.mjs';

export const REPO = fileURLToPath(new URL('../..', import.meta.url));
export const STATIC = path.join(REPO, STATIC_DIR);
export const SITE = 'https://www.noithatminhphuc.com';

function newestMtime(rel) {
  const abs = path.join(REPO, rel);
  if (!existsSync(abs)) return 0;
  const st = statSync(abs);
  if (st.isFile()) return st.mtimeMs;
  return Math.max(0, ...readdirSync(abs, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => statSync(path.join(e.parentPath, e.name)).mtimeMs));
}

export function assertFreshBuild() {
  const config = path.join(REPO, CONFIG_FILE);
  if (!existsSync(path.join(STATIC, 'index.html')) || !existsSync(config)) {
    throw new Error(`no static build at ${OUTPUT_DIR}: run \`env -u PANCAKE_POS_SHOP_API_KEY -u VERCEL_ENV -u DEPLOY_ENV pnpm build\` first`);
  }
  const built = statSync(config).mtimeMs;
  // public/_redirects and public/_headers (Cloudflare rules) are sources too; listed for clarity.
  const sources = ['src', 'public', 'public/_redirects', 'public/_headers', 'astro.config.mjs', 'wrangler.jsonc', 'vercel.json', 'package.json'];
  const newest = Math.max(...sources.map(newestMtime));
  if (newest > built) throw new Error('static build is older than the sources: rebuild before pnpm test:dist');
}

/** Relative paths (posix) of every file served as a static asset (the Worker bundle excluded). */
export function staticFiles() {
  const ignore = assetsIgnore();
  return readdirSync(STATIC, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.relative(STATIC, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
    .filter((rel) => isAsset(rel, ignore));
}

export const htmlPages = () => staticFiles().filter((f) => f.endsWith('.html'));
export const readStatic = (rel) => readFileSync(path.join(STATIC, rel), 'utf8');
export const page = (rel) => parse(readStatic(rel));

/** URL path a static HTML file is served at: san-pham/index.html -> /san-pham/. */
export const pathOfFile = (rel) => `/${rel.replace(/index\.html$/, '')}`;

/** True when a same-origin path is served by a static asset in the output. */
export function existsInOutput(p) {
  const clean = decodeURIComponent(p.split(/[?#]/)[0]);
  const rel = clean.replace(/^\//, '');
  if (!isAsset(rel.replace(/\/$/, ''))) return false;
  if (rel === '' || rel.endsWith('/')) return existsSync(path.join(STATIC, rel, 'index.html'));
  return existsSync(path.join(STATIC, rel)) || existsSync(path.join(STATIC, rel, 'index.html'));
}

export function jsonLdBlocks(root) {
  return root.querySelectorAll('script[type="application/ld+json"]').map((s) => JSON.parse(s.textContent));
}

/** Every node of a JSON-LD block, including @graph members and nested objects. */
export function jsonLdNodes(block) {
  const out = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      out.push(v);
      Object.values(v).forEach(walk);
    }
  };
  walk(block);
  return out;
}

/** What a visitor or a crawler reads: visible text, meta content, alt, aria-label, JSON-LD strings. */
export function readableText(root) {
  const clone = parse(root.toString());
  const ld = jsonLdBlocks(clone).flatMap((b) => jsonLdNodes(b).flatMap((n) => Object.values(n).filter((x) => typeof x === 'string')));
  for (const el of clone.querySelectorAll('script, style, noscript, template')) el.remove();
  // node-html-parser keeps `<!DOCTYPE html>` as a text node: markup, not something anyone reads.
  for (const n of [...clone.childNodes]) if (n.nodeType === 3 && /^\s*<!doctype\b/i.test(n.rawText)) n.remove();
  const attrs = clone.querySelectorAll('[content], [alt], [aria-label], [title]').flatMap((el) => ['content', 'alt', 'aria-label', 'title'].map((a) => el.getAttribute(a)).filter(Boolean));
  return [clone.text, ...attrs, ...ld].join('\n');
}

let pending = null;

/**
 * HTML of every page of the build by URL path, after assertFreshBuild(): the static pages, and
 * the on-demand ones (/lien-he) rendered by the built Worker (tests/helpers/render-on-demand.mjs).
 * Read once per process.
 */
export function builtPages() {
  pending ??= (async () => {
    assertFreshBuild();
    const pages = new Map(htmlPages().map((f) => [pathOfFile(f), readStatic(f)]));
    for (const [route, html] of await renderOnDemandPages(REPO)) {
      if (pages.has(route)) throw new Error(`${route} is both a static page and an on-demand one`);
      pages.set(route, html);
    }
    return pages;
  })();
  return pending;
}

/**
 * Text of a file of the static output a page loads by its same-origin path (/_astro/x.css), or
 * undefined when the output has no such asset.
 */
export function builtAsset(href) {
  const rel = decodeURIComponent(href.split(/[?#]/u)[0]).replace(/^\//u, '');
  const abs = path.join(STATIC, rel);
  return isAsset(rel) && existsSync(abs) && statSync(abs).isFile() ? readFileSync(abs, 'utf8') : undefined;
}

/**
 * Copy lines of every page of the build by URL path (tests/helpers/copy-ledger.mjs), with the
 * scripts and stylesheets each page loads from the output: the one reading of the build behind
 * tests/dist/copy-ledger.test.mjs and `pnpm copy:accept`, so the test and the script cannot
 * disagree on what the ledger is.
 */
export async function builtCopyByRoute() {
  return new Map([...await builtPages()].map(([route, html]) => [route, pageCopyLines(html, { asset: builtAsset, url: new URL(route, SITE).href })]));
}
