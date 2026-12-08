import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const VERIFY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bin/verify.mjs');

test('an unknown VERIFY_SERVE is a harness error (exit 2) before anything starts', () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-serve-'));
  const r = spawnSync(process.execPath, [VERIFY, 'launch'], {
    env: { ...process.env, VERIFY_SERVE: 'preview', VERIFY_STATE_DIR: stateDir },
    encoding: 'utf8',
  });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /VERIFY_SERVE must be dev or build, got "preview"/);
  assert.deepEqual(fs.readdirSync(stateDir), [], 'no state file written');
  fs.rmSync(stateDir, { recursive: true, force: true });
});
