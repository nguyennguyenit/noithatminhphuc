// static-build must judge `pnpm test:dist` by the test counts of THIS run. Its log is appended
// to when VERIFY_RUN_ID is reused, so counts read from the file can belong to an earlier run.
// Hermetic: a fake `pnpm` on PATH stands in for `pnpm build` / `pnpm test:dist` (no real build),
// state and evidence live in temp dirs.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VERIFY = path.resolve(HERE, '../bin/verify.mjs');
const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });

function tmp(prefix) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(d);
  return d;
}

// Fake pnpm: `build` exits 0; `test:dist` prints node:test summary counts from FAKE_DIST_TESTS
// (cancelled from FAKE_DIST_CANCELLED) and exits 0 (as node --test does when a glob matches
// nothing). FAKE_DIST_FORMAT=tap prints the TAP summary node --test uses when CI=true.
function fakePnpmDir() {
  const dir = tmp('ntmp-fake-pnpm-');
  const bin = path.join(dir, 'pnpm');
  fs.writeFileSync(bin, `#!/bin/sh
case "$1" in
  build) echo "[fake] build"; exit 0 ;;
  test:dist)
    n="\${FAKE_DIST_TESTS:-0}"; c="\${FAKE_DIST_CANCELLED:-0}"; p=$((n - c))
    if [ "$FAKE_DIST_FORMAT" = tap ]; then
      echo "TAP version 13"; echo "# Subtest: tests 99"; echo "ok 1 - tests 99"; echo "1..$n"
      echo "# tests $n"; echo "# suites 0"; echo "# pass $p"; echo "# fail 0"; echo "# cancelled $c"; echo "# skipped 0"; echo "# todo 0"
    else
      echo "ℹ tests $n"; echo "ℹ pass $p"; echo "ℹ fail 0"; echo "ℹ cancelled $c"; echo "ℹ skipped 0"
    fi
    exit 0 ;;
  *) echo "[fake] unexpected: $*"; exit 9 ;;
esac
`);
  fs.chmodSync(bin, 0o755);
  return dir;
}

function staticBuild({ runId, evidenceDir, stateDir, pnpmDir, tests, format = 'spec', cancelled = 0 }) {
  const r = spawnSync(process.execPath, [VERIFY, 'static-build'], {
    env: {
      ...process.env,
      PATH: `${pnpmDir}${path.delimiter}${process.env.PATH}`,
      VERIFY_RUN_ID: runId,
      VERIFY_EVIDENCE_DIR: evidenceDir,
      VERIFY_STATE_DIR: stateDir,
      FAKE_DIST_TESTS: String(tests),
      FAKE_DIST_FORMAT: format,
      FAKE_DIST_CANCELLED: String(cancelled),
    },
    encoding: 'utf8',
    timeout: 60_000,
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

test('reused VERIFY_RUN_ID: a 0-test run after a 24-test run still fails static-build', () => {
  const evidenceDir = tmp('ntmp-sb-ev-');
  const stateDir = tmp('ntmp-sb-state-');
  const pnpmDir = fakePnpmDir();
  const opts = { runId: 'same-run', evidenceDir, stateDir, pnpmDir };

  const first = staticBuild({ ...opts, tests: 24 });
  assert.equal(first.code, 0, first.out);

  const second = staticBuild({ ...opts, tests: 0 });
  assert.equal(second.code, 1, `0 tests must fail even with an earlier passing log\n${second.out}`);
  const report = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'same-run', 'static-build.json'), 'utf8'));
  assert.equal(report.testDist.tests, 0, 'static-build.json reports this run, not the earlier one');

  // The log keeps both runs as evidence.
  const log = fs.readFileSync(path.join(evidenceDir, 'same-run', 'logs', 'static-test-dist.log'), 'utf8');
  assert.match(log, /ℹ tests 24[\s\S]*ℹ tests 0/);
});

test('fresh run with 0 dist tests fails; with tests passing succeeds', () => {
  const stateDir = tmp('ntmp-sb-state-');
  const pnpmDir = fakePnpmDir();
  assert.equal(staticBuild({ runId: 'zero', evidenceDir: tmp('ntmp-sb-ev-'), stateDir, pnpmDir, tests: 0 }).code, 1);
  assert.equal(staticBuild({ runId: 'some', evidenceDir: tmp('ntmp-sb-ev-'), stateDir, pnpmDir, tests: 3 }).code, 0);
});

test('TAP summary (node --test under CI=true): N>0 passing succeeds, 0 tests fails', () => {
  const stateDir = tmp('ntmp-sb-state-');
  const pnpmDir = fakePnpmDir();
  const evidenceDir = tmp('ntmp-sb-ev-');
  const ok = staticBuild({ runId: 'tap-some', evidenceDir, stateDir, pnpmDir, tests: 24, format: 'tap' });
  assert.equal(ok.code, 0, ok.out);
  const report = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'tap-some', 'static-build.json'), 'utf8'));
  assert.equal(report.testDist.tests, 24, '`# Subtest: tests 99` is not a summary line');
  assert.equal(staticBuild({ runId: 'tap-zero', evidenceDir: tmp('ntmp-sb-ev-'), stateDir, pnpmDir, tests: 0, format: 'tap' }).code, 1);
});

test('cancelled tests fail static-build even with exit 0 and fail 0, in either format', () => {
  const stateDir = tmp('ntmp-sb-state-');
  const pnpmDir = fakePnpmDir();
  for (const format of ['tap', 'spec']) {
    const r = staticBuild({ runId: `cancel-${format}`, evidenceDir: tmp('ntmp-sb-ev-'), stateDir, pnpmDir, tests: 24, cancelled: 7, format });
    assert.equal(r.code, 1, `${format}\n${r.out}`);
  }
});
