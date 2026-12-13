// Renders the pages the built Worker serves on demand (/lien-he: `prerender = false`, so there is
// no HTML of it in the build output) the way Cloudflare does: the built Worker under
// `wrangler dev --local` (workerd through miniflare, both installed with wrangler). The copy
// ledger (tests/dist/copy-ledger.test.mjs, `pnpm copy:accept`) then reads them like a static page.
//
// - Config: a temporary wrangler.json outside the repo: this build's Worker entry and assets,
//   compatibility flags from wrangler.jsonc, no vars and no secrets (FORMSPREE_ENDPOINT unset: the
//   page shows its "form disabled" notice, as on a deployment without the variable), no crons. In
//   its own directory, so no .env or .dev.vars of the repo is read and the local state
//   (.wrangler) never lands in the repo; the directory is removed afterwards.
// - No network: no banner and no update check (WRANGLER_HIDE_BANNER), no metrics
//   (WRANGLER_SEND_METRICS=false), --local, and the compatibility date of wrangler.jsonc capped at
//   the newest the installed workerd supports: the same date the runtime falls back to, minus the
//   fallback warning, which asks npm for a newer wrangler.
// - The process is stopped when the pages are read (SIGTERM, SIGKILL after 5 s).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CONFIG_FILE, STATIC_DIR, onDemandRoutes } from './build-output.mjs';
import { wranglerConfig } from './wrangler-config.mjs';

const READY_MS = 60_000;

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/** Paths of the build's on-demand pages (not /api/* endpoints); one with a parameter is refused. */
export function onDemandPagePaths(root) {
  return onDemandRoutes(root).filter((r) => r.type === 'page').map(({ route }) => {
    if (/[[\]*:]/u.test(route)) throw new Error(`on-demand page ${route} has a parameter: say which paths of it the ledger reads`);
    return route;
  });
}

async function startWorker(root, dir) {
  const require = createRequire(path.join(root, 'package.json'));
  const wranglerPkg = require.resolve('wrangler/package.json');
  const bin = path.join(path.dirname(wranglerPkg), require(wranglerPkg).bin.wrangler);
  const { supportedCompatibilityDate } = await import(createRequire(wranglerPkg).resolve('miniflare'));
  const repo = wranglerConfig();
  const config = path.join(dir, 'wrangler.json');
  writeFileSync(config, JSON.stringify({
    name: 'copy-ledger-render',
    main: path.join(root, CONFIG_FILE),
    compatibility_date: [repo.compatibility_date, supportedCompatibilityDate].sort()[0],
    compatibility_flags: repo.compatibility_flags,
    assets: { binding: repo.assets.binding, directory: path.join(root, STATIC_DIR) },
  }));
  // Both ports free and per run: two test files render at once (pnpm test:dist runs files in
  // parallel), and wrangler's default inspector port 9229 would collide. freePort() then close
  // is a TOCTOU; wrangler also reloads and rebinds. Retry on EADDRINUSE with a new pair.
  let lastErr;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      return await spawnWorker(root, dir, bin);
    } catch (err) {
      lastErr = err;
      if (!/Address already in use/u.test(String(err?.message))) throw err;
    }
  }
  throw lastErr;
}

async function spawnWorker(root, dir, bin) {
  const port = await freePort();
  const inspectorPort = await freePort();
  const child = spawn(process.execPath, [bin, 'dev', '--config', path.join(dir, 'wrangler.json'), '--local', '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', String(inspectorPort), '--persist-to', path.join(dir, 'state'), '--show-interactive-dev-session=false'], {
    cwd: dir,
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: path.join(dir, 'logs'), FORCE_COLOR: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`wrangler dev not ready after ${READY_MS} ms:\n${output}`)), READY_MS);
    const onData = (chunk) => {
      output += chunk;
      if (/Ready on http:\/\/127\.0\.0\.1:\d+/u.test(output)) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('exit', (code, signal) => {
      clearTimeout(timer);
      reject(new Error(`wrangler dev exited (${code ?? signal}) before it was ready:\n${output}`));
    });
  });
  const stop = () => new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    const kill = setTimeout(() => child.kill('SIGKILL'), 5000);
    child.once('exit', () => {
      clearTimeout(kill);
      resolve();
    });
    child.kill('SIGTERM');
  });
  try {
    await ready;
  } catch (err) {
    await stop();
    throw err;
  }
  return { base: `http://127.0.0.1:${port}`, stop, output: () => output };
}

/**
 * The built Worker of the build at `root`, running under `wrangler dev --local` like
 * renderOnDemandPages uses it: `{ base, stop }`; `stop()` ends the process and removes its
 * temporary directory. For tests of what the deployment answers (statuses, redirects).
 */
export async function startBuiltWorker(root) {
  const dir = mkdtempSync(path.join(tmpdir(), 'built-worker-'));
  try {
    const worker = await startWorker(root, dir);
    return {
      base: worker.base,
      stop: async () => {
        await worker.stop();
        rmSync(dir, { recursive: true, force: true });
      },
    };
  } catch (err) {
    rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}

/** HTML of every on-demand page of the build at `root`, by URL path. */
export async function renderOnDemandPages(root) {
  const paths = onDemandPagePaths(root);
  const pages = new Map();
  if (paths.length === 0) return pages;
  const dir = mkdtempSync(path.join(tmpdir(), 'copy-ledger-worker-'));
  try {
    const worker = await startWorker(root, dir);
    try {
      for (const route of paths) {
        // The canonical URL (trailing slash): the slash-less one answers 301 (src/middleware.ts).
        const res = await fetch(new URL(route.endsWith('/') ? route : `${route}/`, worker.base), { redirect: 'manual' });
        const html = await res.text();
        if (res.status !== 200 || !/^text\/html\b/u.test(res.headers.get('content-type') ?? '')) {
          throw new Error(`${route}: the Worker answered ${res.status} ${res.headers.get('content-type')}, not a page:\n${html.slice(0, 500)}\n${worker.output()}`);
        }
        pages.set(route, html);
      }
    } finally {
      await worker.stop();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return pages;
}
