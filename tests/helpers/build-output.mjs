// Where `pnpm build` writes its output, relative to the project root (the Cloudflare adapter:
// static files in dist/, uploaded as Worker assets; the Worker in dist/_worker.js, see
// wrangler.jsonc). One place to change when the adapter changes.
// Used by tests/dist (via dist-helpers), tests/build and scripts/lighthouse-seo.sh.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const OUTPUT_DIR = 'dist';
export const STATIC_DIR = OUTPUT_DIR;
/** The Worker bundle (wrangler.jsonc `main`): on-demand routes and middleware. */
export const SERVER_DIR = `${OUTPUT_DIR}/_worker.js`;
/**
 * The build-time stamp: the Worker entry, rewritten by every build (there is no config.json on
 * Cloudflare); tests/dist uses its mtime as the build time. Named like the Vercel-era constant.
 */
export const CONFIG_FILE = `${SERVER_DIR}/index.js`;

const REPO = fileURLToPath(new URL('../..', import.meta.url));

/** Names wrangler does not upload as assets: public/.assetsignore, plus the file itself. */
export function assetsIgnore(root = REPO) {
  const lines = readFileSync(path.join(root, 'public/.assetsignore'), 'utf8').split('\n').map((l) => l.trim());
  return ['.assetsignore', ...lines.filter((l) => l && !l.startsWith('#'))];
}

/** True when a STATIC_DIR-relative path (posix) is served as a static asset. */
export function isAsset(rel, ignore = assetsIgnore()) {
  return !ignore.some((name) => rel === name || rel.startsWith(`${name}/`));
}

/**
 * Routes the built Worker renders on demand, from the Astro manifest in SERVER_DIR:
 * [{ route, type }] for the project's own routes with prerender false (Astro internals such as
 * /_image are left out).
 */
export function onDemandRoutes(root = REPO) {
  const dir = path.join(root, SERVER_DIR);
  const file = readdirSync(dir).find((f) => /^manifest_.*\.mjs$/.test(f));
  if (!file) throw new Error(`no Astro manifest in ${dir}`);
  const source = readFileSync(path.join(dir, file), 'utf8');
  const call = 'const manifest = deserializeManifest(';
  const start = source.indexOf(call);
  const end = source.indexOf(');\n', start);
  if (start < 0 || end < 0) throw new Error(`${file}: serialized manifest not found`);
  const manifest = JSON.parse(source.slice(start + call.length, end));
  return manifest.routes
    .map((r) => r.routeData)
    .filter((d) => d.origin === 'project' && d.prerender === false)
    .map((d) => ({ route: d.route, type: d.type }));
}
