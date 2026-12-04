// Runs `node --test` on files and returns its exit status and the events of
// scripts/lib/test-event-reporter.mjs. Shared by scripts/test-nonempty.mjs and
// scripts/prove-property-on-commit.mjs.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPORTER = fileURLToPath(new URL('./test-event-reporter.mjs', import.meta.url));

/**
 * @param {string} cwd  directory the files are relative to
 * @param {string[]} files
 * @param {{ args?: string[], showSpec?: boolean }} [opts]  args: extra node --test flags;
 *   showSpec: also print the spec reporter to this process's stdout (stderr inherited too)
 * @returns {{ status: number, events: object[] }}
 */
export function runNodeTests(cwd, files, { args = [], showSpec = false } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'node-test-events-'));
  const out = path.join(dir, 'events.jsonl');
  try {
    const reporters = [`--test-reporter=${REPORTER}`, `--test-reporter-destination=${out}`];
    if (showSpec) reporters.unshift('--test-reporter=spec', '--test-reporter-destination=stdout');
    // A top-level run even when the caller itself runs inside a test: node:test skips the files of
    // a nested run (NODE_TEST_CONTEXT set) and reports none of them.
    const { NODE_TEST_CONTEXT, ...env } = process.env;
    const r = spawnSync(process.execPath, ['--test', ...args, ...reporters, ...files], {
      cwd,
      env,
      stdio: showSpec ? 'inherit' : 'ignore',
    });
    if (r.error) throw r.error;
    const text = existsSync(out) ? readFileSync(out, 'utf8') : '';
    return { status: r.status ?? 1, events: text.split('\n').filter(Boolean).map((l) => JSON.parse(l)) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
