// Regression tests for Hoa Tiên's harness bugs, isolated from a live verify session.
// Recipes: PR #1 comments 7296082263 (bugs 1, 2 different-runId, 3) and 7296282901 (bug 2 same-runId).
// Stub v3 writes launchToken the way real launch does (comment 7296880815).
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(HERE, '..');
const VERIFY = path.join(SKILL_DIR, 'bin/verify.mjs');
const STUB_V3 = path.join(HERE, 'fixtures/stub-v3.mjs');
const OFF_ORIGIN_PROBE = path.join(HERE, 'fixtures/off-origin-probe.mjs');
const REAL_STATE_DIR = path.join(SKILL_DIR, '.state');

const trackedPids = new Set();
const tempDirs = new Set();

function trackPid(pid) {
  if (pid) trackedPids.add(pid);
  return pid;
}

function killTracked() {
  for (const pid of trackedPids) {
    try { process.kill(pid, 'SIGTERM'); } catch { /* already gone */ }
  }
  for (const pid of trackedPids) {
    try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ }
  }
  trackedPids.clear();
}

function rmTemps() {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  tempDirs.clear();
}

after(() => {
  killTracked();
  rmTemps();
});

function tmpDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.add(dir);
  return dir;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close((err) => (err ? reject(err) : resolve(port)));
    });
    s.on('error', reject);
  });
}

function spawnSleep(seconds) {
  const child = spawn('sleep', [String(seconds)], { detached: true, stdio: 'ignore' });
  child.unref();
  return trackPid(child.pid);
}

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

function writeState(stateDir, state) {
  fs.mkdirSync(stateDir, { recursive: true });
  const file = path.join(stateDir, `instance-${state.port}.json`);
  fs.writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
  return file;
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

// Every scenario pins both static-check flags so values inherited from the
// caller's shell (VERIFY_SKIP_STATIC is a documented production option) never
// change what a test exercises.
function scenarioEnv(baseEnv, { failStatic = false, stub = false } = {}) {
  const env = {
    ...baseEnv,
    VERIFY_SKIP_STATIC: '0',
    VERIFY_STUB_STATIC_FAIL: failStatic ? '1' : '0',
  };
  if (stub) env.NODE_OPTIONS = stubNodeOptions(STUB_V3);
  return env;
}

// NODE_OPTIONS splits on spaces; an encoded file URL survives any repo path.
function stubNodeOptions(stubPath) {
  return `--import=${pathToFileURL(stubPath).href}`;
}

function runProve({ runId, evidenceDir, stateDir, port, mockPort, scenario, baseEnv = process.env }) {
  const env = {
    ...scenarioEnv(baseEnv, scenario),
    VERIFY_RUN_ID: runId,
    VERIFY_EVIDENCE_DIR: evidenceDir,
    VERIFY_STATE_DIR: stateDir,
    VERIFY_PORT: String(port),
    VERIFY_MOCK_PORT: String(mockPort),
  };
  const r = spawnSync(process.execPath, [VERIFY, 'prove'], {
    cwd: SKILL_DIR,
    env,
    encoding: 'utf8',
    timeout: 180_000,
  });
  const combined = `${r.stdout || ''}${r.stderr || ''}`;
  process.stdout.write(r.stdout || '');
  process.stderr.write(r.stderr || '');
  return { code: r.status ?? r.signal ?? 2, combined, stdout: r.stdout || '', stderr: r.stderr || '' };
}

const DIRTY_ENV = { ...process.env, VERIFY_SKIP_STATIC: '1', VERIFY_STUB_STATIC_FAIL: '1' };

describe('Hoa Tiên harness regressions', { concurrency: 1 }, () => {
  test('bug 1: features pass + static pass → prove exit 0', { timeout: 180_000 }, async () => {
    const port = await freePort();
    const mockPort = await freePort();
    const stateDir = tmpDir('ntmp-b1pass-state-');
    const evidenceDir = tmpDir('ntmp-b1pass-ev-');
    const r = runProve({
      runId: 'c1-pass',
      evidenceDir,
      stateDir,
      port,
      mockPort,
      scenario: { stub: true, failStatic: false },
    });
    const prove = JSON.parse(read(path.join(evidenceDir, 'c1-pass/prove.json')));
    assert.equal(prove.staticCheck, 'pass', `expected real static-check pass, got ${prove.staticCheck}`);
    assert.equal(prove.harnessCompleted, true);
    assert.deepEqual(Object.values(prove.features).every((v) => v === 'pass'), true);
    assert.equal(r.code, 0, `static=pass must yield prove exit 0; got ${r.code}\n${r.combined}`);
    assert.equal(fs.existsSync(path.join(REAL_STATE_DIR, `instance-${port}.json`)), false);
  });

  test('bug 1: static-check fail → prove exit 1', { timeout: 60_000 }, async () => {
    const port = await freePort();
    const mockPort = await freePort();
    const stateDir = tmpDir('ntmp-b1fail-state-');
    const evidenceDir = tmpDir('ntmp-b1fail-ev-');
    const r = runProve({
      runId: 'c1-fail',
      evidenceDir,
      stateDir,
      port,
      mockPort,
      scenario: { stub: true, failStatic: true },
    });
    const prove = JSON.parse(read(path.join(evidenceDir, 'c1-fail/prove.json')));
    assert.equal(prove.staticCheck, 'fail');
    assert.equal(prove.harnessCompleted, true);
    assert.deepEqual(Object.values(prove.features).every((v) => v === 'pass'), true);
    assert.equal(r.code, 1, `static=fail must yield prove exit 1; got ${r.code}\n${r.combined}`);
  });

  test('scenario env pins static flags against an inherited dirty env', () => {
    const pass = scenarioEnv(DIRTY_ENV, { stub: true, failStatic: false });
    assert.equal(pass.VERIFY_SKIP_STATIC, '0');
    assert.equal(pass.VERIFY_STUB_STATIC_FAIL, '0');
    const fail = scenarioEnv(DIRTY_ENV, { stub: true, failStatic: true });
    assert.equal(fail.VERIFY_SKIP_STATIC, '0');
    assert.equal(fail.VERIFY_STUB_STATIC_FAIL, '1');
    const plain = scenarioEnv(DIRTY_ENV);
    assert.equal(plain.VERIFY_SKIP_STATIC, '0');
    assert.equal(plain.VERIFY_STUB_STATIC_FAIL, '0');
  });

  test('static-check fail scenario holds under inherited VERIFY_SKIP_STATIC=1', { timeout: 60_000 }, async () => {
    const port = await freePort();
    const mockPort = await freePort();
    const stateDir = tmpDir('ntmp-b1dirty-state-');
    const evidenceDir = tmpDir('ntmp-b1dirty-ev-');
    const r = runProve({
      runId: 'c1-dirty',
      evidenceDir,
      stateDir,
      port,
      mockPort,
      scenario: { stub: true, failStatic: true },
      baseEnv: DIRTY_ENV,
    });
    const prove = JSON.parse(read(path.join(evidenceDir, 'c1-dirty/prove.json')));
    assert.equal(prove.staticCheck, 'fail');
    assert.equal(r.code, 1, r.combined);
  });

  test('stub preload loads from a path containing spaces', () => {
    const dir = tmpDir('ntmp dir with space-');
    const stub = path.join(dir, 'sub dir', 'stub-v3.mjs');
    fs.mkdirSync(path.dirname(stub), { recursive: true });
    fs.copyFileSync(STUB_V3, stub);
    const r = spawnSync(process.execPath, ['-e', 'process.exit(0)'], {
      env: { ...process.env, NODE_OPTIONS: stubNodeOptions(stub) },
      encoding: 'utf8',
      timeout: 30_000,
    });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  });

  test('bug 2: refused prove, different runId, session A stays alive', { timeout: 30_000 }, async () => {
    const port = await freePort();
    const mockPort = await freePort();
    const stateDir = tmpDir('ntmp-b2diff-state-');
    const evA = tmpDir('ntmp-b2diff-evA-');
    const evB = tmpDir('ntmp-b2diff-evB-');
    const astroPid = spawnSleep(86400);
    const mockPid = spawnSleep(86400);
    const sessionA = path.join(evA, 'session-A');
    fs.mkdirSync(sessionA, { recursive: true });
    const state = {
      runId: 'session-A',
      evidenceDir: sessionA,
      astroPid,
      mockPid,
      port,
      mockPort,
      baseUrl: `http://127.0.0.1:${port}`,
      mockUrl: `http://127.0.0.1:${mockPort}`,
      gitSha: 'x',
      astroDirExisted: true,
      listenerPids: [],
    };
    const stateFile = writeState(stateDir, state);
    const before = read(stateFile);
    const r = runProve({
      runId: 'session-B',
      evidenceDir: evB,
      stateDir,
      port,
      mockPort,
    });
    assert.equal(r.code, 3, r.combined);
    assert.equal(alive(astroPid), true, 'A-astro-KILLED');
    assert.equal(alive(mockPid), true, 'A-mock-KILLED');
    assert.equal(read(stateFile), before, 'session-A state file changed');
    assert.equal(fs.existsSync(path.join(sessionA, 'cleanup.json')), false);
    assert.deepEqual(fs.readdirSync(evB), [], 'refused prove wrote into its evidence root');
  });

  test('bug 2: refused prove, same runId, session A stays alive', { timeout: 30_000 }, async () => {
    const port = await freePort();
    const mockPort = await freePort();
    const stateDir = tmpDir('ntmp-b2same-state-');
    const evA = tmpDir('ntmp-b2same-evA-');
    const evB = tmpDir('ntmp-b2same-evB-');
    const astroPid = spawnSleep(86400);
    const mockPid = spawnSleep(86400);
    const sessionA = path.join(evA, 'same-id');
    fs.mkdirSync(sessionA, { recursive: true });
    const marker = path.join(sessionA, 'owned-by-A.txt');
    fs.writeFileSync(marker, 'session-A\n');
    const state = {
      runId: 'same-id',
      evidenceDir: sessionA,
      astroPid,
      mockPid,
      port,
      mockPort,
      baseUrl: `http://127.0.0.1:${port}`,
      mockUrl: `http://127.0.0.1:${mockPort}`,
      gitSha: 'x',
      astroDirExisted: true,
      listenerPids: [],
    };
    const stateFile = writeState(stateDir, state);
    const before = read(stateFile);
    const beforeA = fs.readdirSync(sessionA).sort().join(',');
    const r = runProve({
      runId: 'same-id',
      evidenceDir: evB,
      stateDir,
      port,
      mockPort,
    });
    assert.equal(r.code, 3, r.combined);
    assert.equal(alive(astroPid), true, 'A-astro-KILLED');
    assert.equal(alive(mockPid), true, 'A-mock-KILLED');
    assert.equal(read(stateFile), before, 'session-A state file changed');
    assert.equal(fs.readdirSync(sessionA).sort().join(','), beforeA, 'session-A evidence dir changed');
    assert.equal(fs.existsSync(path.join(sessionA, 'cleanup.json')), false);
    assert.deepEqual(fs.readdirSync(evB), [], 'refused prove wrote into its evidence root');
  });

  test('bug 2: refused prove, same runId and same evidence dir, session A evidence untouched', { timeout: 30_000 }, async () => {
    const port = await freePort();
    const mockPort = await freePort();
    const stateDir = tmpDir('ntmp-b2shared-state-');
    const evRoot = tmpDir('ntmp-b2shared-ev-');
    const astroPid = spawnSleep(86400);
    const mockPid = spawnSleep(86400);
    const sessionA = path.join(evRoot, 'shared-id');
    fs.mkdirSync(path.join(sessionA, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(sessionA, 'prove.json'), '{"owner":"session-A"}\n');
    fs.writeFileSync(path.join(sessionA, 'logs', 'step-1-launch.log'), 'session-A launch log\n');
    fs.writeFileSync(path.join(sessionA, 'owned-by-A.txt'), 'session-A\n');
    const stateFile = writeState(stateDir, {
      runId: 'shared-id',
      evidenceDir: sessionA,
      astroPid,
      mockPid,
      port,
      mockPort,
      baseUrl: `http://127.0.0.1:${port}`,
      mockUrl: `http://127.0.0.1:${mockPort}`,
      gitSha: 'x',
      astroDirExisted: true,
      listenerPids: [],
    });
    const before = read(stateFile);
    const snapshot = () => fs.readdirSync(evRoot, { recursive: true }).sort().map((rel) => {
      const abs = path.join(evRoot, rel);
      return [rel, fs.statSync(abs).isFile() ? read(abs) : '<dir>'];
    });
    const beforeEv = snapshot();
    const r = runProve({
      runId: 'shared-id',
      evidenceDir: evRoot,
      stateDir,
      port,
      mockPort,
    });
    assert.equal(r.code, 3, r.combined);
    assert.equal(alive(astroPid), true, 'A-astro-KILLED');
    assert.equal(alive(mockPid), true, 'A-mock-KILLED');
    assert.equal(read(stateFile), before, 'session-A state file changed');
    assert.deepEqual(snapshot(), beforeEv, 'session-A evidence (prove.json, logs) changed');
  });

  test('bug 3: resolvePath does not follow off-origin redirect', { timeout: 30_000 }, async (t) => {
    const pw = path.join(SKILL_DIR, 'node_modules/playwright');
    if (!fs.existsSync(pw)) {
      t.skip('playwright not installed under the skill package; skip instead of npm ci');
      return;
    }
    const r = spawnSync(process.execPath, [OFF_ORIGIN_PROBE], {
      cwd: SKILL_DIR,
      encoding: 'utf8',
      timeout: 30_000,
      env: { ...process.env },
    });
    process.stdout.write(r.stdout || '');
    process.stderr.write(r.stderr || '');
    const combined = `${r.stdout || ''}${r.stderr || ''}`;
    assert.equal(r.status, 0, combined);
    const jsonLine = (r.stdout || '').split('\n').map((l) => l.trim()).find((l) => l.startsWith('{"chain"'));
    assert.ok(jsonLine, `missing resolvePath JSON:\n${combined}`);
    const result = JSON.parse(jsonLine);
    assert.equal(result.ok, false);
    assert.equal(result.error, 'cross-origin');
    assert.match(r.stdout || '', /EXT_HITS=\[\]/);
    assert.equal((r.stderr || '').includes('[external origin got request]'), false);
  });
});
