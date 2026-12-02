// Shared reading of the static build output (dist/ without the Worker, see
// tests/helpers/build-output.mjs) for tests/dist.
// Every dist test file calls assertFreshBuild() first: a missing or stale build fails the run
// instead of silently checking an old output. Run: pnpm build && pnpm test:dist
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'node-html-parser';
import { REPO, assetsIgnore, buildOutput, isAsset } from '../helpers/build-output.mjs';

export { REPO };
export const OUTPUT = buildOutput();
export const STATIC = OUTPUT.staticDir;
export const SITE = 'https://www.noithatminhphuc.com';

function newestMtime(rel) {
  const abs = path.join(REPO, rel);
  if (!existsSync(abs)) return 0;
  const st = statSync(abs);
  if (st.isFile()) return st.mtimeMs;
  return Math.max(0, ...readdirSync(abs, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => statSync(path.join(e.parentPath, e.name)).mtimeMs));
}

export function assertFreshBuild() {
  if (!existsSync(path.join(STATIC, 'index.html')) || !existsSync(OUTPUT.stamp)) {
    throw new Error('no build at dist/ (static files + dist/_worker.js): run `env -u PANCAKE_POS_SHOP_API_KEY pnpm build` first');
  }
  const built = statSync(OUTPUT.stamp).mtimeMs;
  const sources = ['src', 'public', 'astro.config.mjs', 'wrangler.jsonc', 'vercel.json', 'package.json'];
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
  const attrs = clone.querySelectorAll('[content], [alt], [aria-label], [title]').flatMap((el) => ['content', 'alt', 'aria-label', 'title'].map((a) => el.getAttribute(a)).filter(Boolean));
  return [clone.text, ...attrs, ...ld].join('\n');
}
