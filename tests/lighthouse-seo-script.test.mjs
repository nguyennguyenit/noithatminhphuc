// scripts/lighthouse-seo.sh must measure the server it started on a clean build:
// refuse a port that already has a listener (an old server would be measured instead), and
// build with production switches and the POS key removed and the catalog pinned to the snapshot.
// Hermetic: a fake `pnpm` on PATH stands in for `pnpm build` and `pnpm dlx lighthouse`.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = path.join(REPO, 'scripts/lighthouse-seo.sh');
const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });

function tmp(prefix) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temps.push(d);
  return d;
}

// `build` records the env it ran with; `dlx lighthouse <url> ... --output-path=<f>` writes a
// passing report for <url> without starting Chrome.
function fakePnpm(envLog) {
  const dir = tmp('ntmp-lh-pnpm-');
  fs.writeFileSync(path.join(dir, 'pnpm'), `#!/bin/sh
if [ "$1" = build ]; then
  { echo "VERCEL_ENV=\${VERCEL_ENV-<unset>}"; echo "DEPLOY_ENV=\${DEPLOY_ENV-<unset>}"; echo "CATALOG_SOURCE=\${CATALOG_SOURCE-<unset>}"; echo "KEY=\${PANCAKE_POS_SHOP_API_KEY-<unset>}"; echo "PUBLIC_SITE_URL=\${PUBLIC_SITE_URL-<unset>}"; } > "${envLog}"
  exit 0
fi
if [ "$1" = dlx ]; then
  url="$3"; out=""
  for a in "$@"; do case "$a" in --output-path=*) out="\${a#--output-path=}";; esac; done
  printf '{"lighthouseVersion":"fake","finalDisplayedUrl":"%s","fetchTime":"%s","categories":{"seo":{"score":1,"auditRefs":[]}},"audits":{}}' "$url" "$(date -u +%Y-%m-%dT%H:%M:%S.999Z)" > "$out"
  exit 0
fi
echo "[fake pnpm] unexpected: $*"; exit 9
`);
  fs.chmodSync(path.join(dir, 'pnpm'), 0o755);
  return dir;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close((e) => (e ? reject(e) : resolve(port)));
    });
  });
}

function runScript(env) {
  return new Promise((resolve) => {
    const child = spawn('bash', [SCRIPT, tmp('ntmp-lh-ev-')], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => child.kill('SIGTERM'), 60_000);
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, out }); });
  });
}

// A PATH with the fake pnpm and the commands the script runs, but no lsof: the port check must
// not depend on it (a missing lsof once read as "port free").
function pathWithoutLsof(envLog) {
  const bin = tmp('ntmp-lh-bin-');
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  for (const cmd of ['bash', 'dirname', 'mkdir', 'rm', 'date', 'env', 'curl', 'tr', 'grep', 'seq', 'sleep', 'jq', 'cat']) {
    const r = spawnSync('/bin/sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' });
    const target = r.stdout.trim();
    if (r.status === 0 && target.startsWith('/')) fs.symlinkSync(target, path.join(bin, cmd));
  }
  const PATH = `${fakePnpm(envLog)}${path.delimiter}${bin}`;
  assert.notEqual(spawnSync('/bin/sh', ['-c', 'command -v lsof'], { env: { PATH } }).status, 0, 'lsof is still on the test PATH');
  return PATH;
}

test('a port that already has a listener is refused before building or measuring', async () => {
  const old = http.createServer((q, s) => { s.writeHead(200); s.end('<title>old build</title>'); });
  await new Promise((r) => old.listen(0, '127.0.0.1', r));
  const port = old.address().port;
  const envLog = path.join(tmp('ntmp-lh-envlog-'), 'env.txt');
  try {
    const r = await runScript({ ...process.env, PATH: `${fakePnpm(envLog)}${path.delimiter}${process.env.PATH}`, LIGHTHOUSE_PORT: String(port) });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, new RegExp(`port ${port} already has a listener`));
    assert.equal(fs.existsSync(envLog), false, 'nothing was built');
  } finally {
    await new Promise((r) => old.close(r));
  }
});

test('without lsof on PATH, a port that already has a listener is still refused before building', async () => {
  const old = http.createServer((q, s) => { s.writeHead(200); s.end('<title>old build</title>'); });
  await new Promise((r) => old.listen(0, '127.0.0.1', r));
  const port = old.address().port;
  const envLog = path.join(tmp('ntmp-lh-envlog-'), 'env.txt');
  try {
    const r = await runScript({ ...process.env, PATH: pathWithoutLsof(envLog), LIGHTHOUSE_PORT: String(port) });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, new RegExp(`port ${port} already has a listener`));
    assert.equal(fs.existsSync(envLog), false, 'nothing was built');
  } finally {
    await new Promise((r) => old.close(r));
  }
});

test('without lsof on PATH, a free port passes the port check and the build runs', async () => {
  const port = await freePort();
  const envLog = path.join(tmp('ntmp-lh-envlog-'), 'env.txt');
  const r = await runScript({ ...process.env, PATH: pathWithoutLsof(envLog), LIGHTHOUSE_PORT: String(port) });
  assert.doesNotMatch(r.out, /already has a listener|cannot check port/, r.out);
  assert.ok(fs.existsSync(envLog), `the build ran:\n${r.out}`);
});

test('a port that cannot be checked is refused before building', async () => {
  const envLog = path.join(tmp('ntmp-lh-envlog-'), 'env.txt');
  const r = await runScript({ ...process.env, PATH: `${fakePnpm(envLog)}${path.delimiter}${process.env.PATH}`, LIGHTHOUSE_PORT: 'not-a-port' });
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /cannot check port not-a-port/);
  assert.equal(fs.existsSync(envLog), false, 'nothing was built');
});

test('the measured build drops production switches and the POS key, pins the snapshot', async () => {
  const port = await freePort();
  const envLog = path.join(tmp('ntmp-lh-envlog-'), 'env.txt');
  const r = await runScript({
    ...process.env,
    PATH: `${fakePnpm(envLog)}${path.delimiter}${process.env.PATH}`,
    LIGHTHOUSE_PORT: String(port),
    VERCEL_ENV: 'production',
    DEPLOY_ENV: 'production',
    CATALOG_SOURCE: 'live',
    PANCAKE_POS_SHOP_API_KEY: 'KEY-CANARY-LH',
  });
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(fs.readFileSync(envLog, 'utf8').trim().split('\n'), [
    'VERCEL_ENV=<unset>',
    'DEPLOY_ENV=<unset>',
    'CATALOG_SOURCE=snapshot',
    'KEY=<unset>',
    `PUBLIC_SITE_URL=http://127.0.0.1:${port}`,
  ]);
  assert.match(r.out, /serving: this script's server answers/);
  assert.ok(!r.out.includes('KEY-CANARY-LH'));
  // The server it started is gone afterwards.
  await new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(port, '127.0.0.1', () => s.close(resolve));
  });
});
