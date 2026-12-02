// Where a build lands with the Cloudflare adapter (astro.config.mjs, wrangler.jsonc): static
// files in dist/ (uploaded as Worker assets), the Worker in dist/_worker.js/. Every test and
// script that reads the build output takes its paths from here.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = fileURLToPath(new URL('../..', import.meta.url));

/** Output paths for a project root (the repo, or a throwaway copy in tests/build). */
export function buildOutput(root = REPO) {
  const dir = path.join(root, 'dist');
  const workerDir = path.join(dir, '_worker.js');
  return {
    dir,
    /** Root of the static files (wrangler.jsonc assets.directory). */
    staticDir: dir,
    /** The Worker bundle (wrangler.jsonc main): on-demand routes and middleware. */
    workerDir,
    /** Worker entry, rewritten by every build: its mtime dates the build. */
    stamp: path.join(workerDir, 'index.js'),
  };
}

/** Names wrangler does not upload as assets: public/.assetsignore, plus the file itself. */
export function assetsIgnore(root = REPO) {
  const lines = readFileSync(path.join(root, 'public/.assetsignore'), 'utf8').split('\n').map((l) => l.trim());
  return ['.assetsignore', ...lines.filter((l) => l && !l.startsWith('#'))];
}

/** True when an output-relative path (posix) is served as a static asset. */
export function isAsset(rel, ignore = assetsIgnore()) {
  return !ignore.some((name) => rel === name || rel.startsWith(`${name}/`));
}

/**
 * Routes the built Worker renders on demand, from the Astro manifest in dist/_worker.js:
 * [{ route, type }] for the project's own routes with prerender false (Astro internals such as
 * /_image are left out).
 */
export function onDemandRoutes(root = REPO) {
  const { workerDir } = buildOutput(root);
  const file = readdirSync(workerDir).find((f) => /^manifest_.*\.mjs$/.test(f));
  if (!file) throw new Error(`no Astro manifest in ${workerDir}`);
  const source = readFileSync(path.join(workerDir, file), 'utf8');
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

/** Files under a directory whose bytes contain `needle` (absolute paths); [] when it is missing. */
export function grepTree(dir, needle) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name))
    .filter((f) => readFileSync(f).includes(needle));
}
