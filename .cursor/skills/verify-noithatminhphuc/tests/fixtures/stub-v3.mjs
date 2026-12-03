// Preloaded via NODE_OPTIONS into every `node verify.mjs <step>` child that prove() spawns.
// Stubs launch/doctor/drive/cleanup/static-build. Launch writes state with this process's
// VERIFY_LAUNCH_TOKEN, the same way the real launch does.
// `prove` (parent) runs the real code. `static-check` is real unless
// VERIFY_STUB_STATIC_FAIL=1, in which case it exits 1 (so we can assert prove → 1
// without mutating app source).
import fs from 'node:fs';
import path from 'node:path';

const sub = process.argv[2];
const runId = process.env.VERIFY_RUN_ID;
const ev = process.env.VERIFY_EVIDENCE_DIR && runId
  ? path.join(process.env.VERIFY_EVIDENCE_DIR, runId)
  : null;
const port = process.env.VERIFY_PORT || '4377';
const mockPort = process.env.VERIFY_MOCK_PORT || '4378';
const stateDir = process.env.VERIFY_STATE_DIR;

if (process.env.VERIFY_STUB_STATIC_FAIL === '1' && sub === 'static-check') {
  if (ev) {
    fs.mkdirSync(path.join(ev, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(ev, 'static-check.json'), `${JSON.stringify({ command: 'stub', exitCode: 1 })}\n`);
  }
  console.log('[stub] static-check -> exit 1');
  process.exit(1);
}

// static-build (pnpm build + pnpm test:dist) is out of scope here and too slow for a unit
// run: stubbed as a pass. Its own guard is tested in static-build-run-counts.test.mjs.
if (sub === 'static-build') {
  if (ev) {
    fs.mkdirSync(ev, { recursive: true });
    fs.writeFileSync(path.join(ev, 'static-build.json'), `${JSON.stringify({ command: 'stub', exitCode: 0 })}\n`);
  }
  console.log('[stub] static-build -> exit 0');
  process.exit(0);
}

if (['launch', 'doctor', 'drive', 'cleanup'].includes(sub)) {
  if (sub === 'launch') {
    if (!stateDir || !runId || !process.env.VERIFY_LAUNCH_TOKEN) {
      console.error('[stub] launch missing VERIFY_STATE_DIR / VERIFY_RUN_ID / VERIFY_LAUNCH_TOKEN');
      process.exit(2);
    }
    fs.mkdirSync(stateDir, { recursive: true });
    if (ev) fs.mkdirSync(ev, { recursive: true });
    const state = {
      runId,
      launchToken: process.env.VERIFY_LAUNCH_TOKEN,
      evidenceDir: ev,
      astroPid: process.pid,
      mockPid: process.pid,
      port: Number(port),
      mockPort: Number(mockPort),
      baseUrl: `http://127.0.0.1:${port}`,
      mockUrl: `http://127.0.0.1:${mockPort}`,
      gitSha: 'x',
      astroDirExisted: true,
      listenerPids: [],
      startedAt: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(stateDir, `instance-${port}.json`), `${JSON.stringify(state, null, 2)}\n`);
  }
  if (sub === 'drive' && ev) {
    fs.mkdirSync(path.join(ev, process.argv[3]), { recursive: true });
    fs.writeFileSync(path.join(ev, process.argv[3], 'stub.png'), 'png');
  }
  console.log(`[stub] ${sub} ${process.argv.slice(3).join(' ')} -> exit 0`);
  process.exit(0);
}
