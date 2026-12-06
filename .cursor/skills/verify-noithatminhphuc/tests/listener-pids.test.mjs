// listenerPids must not depend on where the real lsof is installed.
// Inject candidate paths (a fake lsof outside PATH) so the test is hermetic
// on macOS (/usr/sbin/lsof) and on Ubuntu CI (/usr/bin/lsof).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { listenerPids } from '../lib/procs.mjs';

const SENTINEL = 424242;

function writeFakeLsof(dir, pidToPrint) {
  const bin = path.join(dir, 'lsof');
  fs.writeFileSync(bin, `#!/bin/sh\necho ${pidToPrint}\n`);
  fs.chmodSync(bin, 0o755);
  return bin;
}

test('listenerPids uses an injected lsof candidate that is not on PATH', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lsof-fake-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const fake = writeFakeLsof(dir, SENTINEL);
  const pids = listenerPids(1, { candidates: [fake] });
  assert.deepEqual(pids, [SENTINEL]);
});

test('listenerPids throws a clear error when no lsof candidate exists', () => {
  const missing = path.join(os.tmpdir(), 'no-lsof-here', 'lsof');
  assert.equal(fs.existsSync(missing), false);
  assert.throws(
    () => listenerPids(1, { candidates: [missing] }),
    (err) => err instanceof Error && /lsof not found/i.test(err.message),
  );
});
