// Runs scripts/catalog.mjs with an explicitly declared environment: nothing is inherited from
// the shell (no real key, no real base URL). Live runs must target a loopback mock.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../../scripts/catalog.mjs', import.meta.url));
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const LOOPBACK_BASE = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+\//;

export async function runCatalogCli(args, env = {}, { allowNonLoopbackBase = false } = {}) {
  if (env.PANCAKE_POS_BASE_URL === undefined && env.CATALOG_SOURCE === 'live') {
    throw new Error('test must point PANCAKE_POS_BASE_URL at a mock');
  }
  if (env.PANCAKE_POS_BASE_URL !== undefined && !LOOPBACK_BASE.test(env.PANCAKE_POS_BASE_URL) && !allowNonLoopbackBase) {
    throw new Error(`refusing non-loopback PANCAKE_POS_BASE_URL in tests: ${env.PANCAKE_POS_BASE_URL}`);
  }
  const child = spawn(process.execPath, [CLI, ...args], {
    cwd: REPO,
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
