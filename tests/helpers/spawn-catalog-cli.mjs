// Runs scripts/catalog.mjs with an explicitly declared environment: nothing is inherited from
// the shell (no real key, no real base URL). Live runs must target a loopback mock.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../../scripts/catalog.mjs', import.meta.url));
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const LOOPBACK_BASE = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+\//;

/** `repoDir`: run the CLI of a repo copy (see copyCatalogCli), so its default paths resolve there. */
export async function runCatalogCli(args, env = {}, { allowNonLoopbackBase = false, repoDir = null } = {}) {
  if (env.PANCAKE_POS_BASE_URL === undefined && env.CATALOG_SOURCE === 'live') {
    throw new Error('test must point PANCAKE_POS_BASE_URL at a mock');
  }
  if (env.PANCAKE_POS_BASE_URL !== undefined && !LOOPBACK_BASE.test(env.PANCAKE_POS_BASE_URL) && !allowNonLoopbackBase) {
    throw new Error(`refusing non-loopback PANCAKE_POS_BASE_URL in tests: ${env.PANCAKE_POS_BASE_URL}`);
  }
  const child = spawn(process.execPath, [repoDir ? path.join(repoDir, 'scripts/catalog.mjs') : CLI, ...args], {
    cwd: repoDir ?? REPO,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => (stdout += chunk));
  child.stderr.on('data', (chunk) => (stderr += chunk));
  const { promise, resolve } = Promise.withResolvers();
  child.on('close', (code) => resolve({ code, stdout, stderr }));
  return promise;
}

/** A throwaway repo copy holding only the CLI and the catalog library (no src/data/). */
export function copyCatalogCli() {
  const dir = mkdtempSync(path.join(tmpdir(), 'catalog-repo-'));
  mkdirSync(path.join(dir, 'src/lib'), { recursive: true });
  cpSync(path.join(REPO, 'scripts/catalog.mjs'), path.join(dir, 'scripts/catalog.mjs'));
  cpSync(path.join(REPO, 'src/lib/catalog'), path.join(dir, 'src/lib/catalog'), { recursive: true });
  mkdirSync(path.join(dir, 'src/lib/http'), { recursive: true });
  cpSync(path.join(REPO, 'src/lib/http/loopback.ts'), path.join(dir, 'src/lib/http/loopback.ts'));
  cpSync(path.join(REPO, 'src/lib/deploy-env.ts'), path.join(dir, 'src/lib/deploy-env.ts'));
  writeFileSync(path.join(dir, 'package.json'), '{ "type": "module" }\n');
  return dir;
}
