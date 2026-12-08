#!/usr/bin/env node
// verify-noithatminhphuc CLI: launch | doctor | drive | static-check | static-build | cleanup | prove
// Usage is documented in ../SKILL.md. Exit codes:
//   0 ok · 1 checks failed (app bug found) · 2 harness/launch error · 3 refused (port busy / instance exists)
// prove exits 0 only when every feature, static-check and static-build pass.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  SKILL_DIR, REPO_DIR, HOST, PORT, MOCK_PORT, BASE_URL, MOCK_URL, STATE_DIR, STATE_FILE, SITE_TITLE,
  POS_MOCK_PATH, HARNESS_POS_KEY, newRunId, newLaunchToken, evidenceDirFor, ensureDir, writeJson, readJson,
} from '../lib/config.mjs';
import { alive, listenerPids, describePid, processTree, spawnDetached, killTree, sleep } from '../lib/procs.mjs';

const SELF = fileURLToPath(import.meta.url);
// What `launch` serves: `dev` (default) runs `astro dev`, for editing with instant reloads;
// `build` builds the site and serves it with the production Worker under `wrangler dev` (CI).
const SERVE = process.env.VERIFY_SERVE || 'dev';
if (!['dev', 'build'].includes(SERVE)) {
  console.log(`[verify] VERIFY_SERVE must be dev or build, got ${JSON.stringify(SERVE)}`);
  process.exit(2);
}
const FEATURES = ['home-navigation', 'contact-lead-form', 'product-catalog', 'policy-pages'];
const log = (...a) => console.log('[verify]', ...a);

const readState = () => (fs.existsSync(STATE_FILE) ? readJson(STATE_FILE) : null);
const gitSha = () => execFileSync('git', ['-C', REPO_DIR, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

function runLogged(cmd, args, { cwd, logFile, env }) {
  return new Promise((resolve) => {
    ensureDir(path.dirname(logFile));
    const out = fs.createWriteStream(logFile, { flags: 'a' });
    out.write(`$ (cd ${cwd} && ${[cmd, ...args].join(' ')})\n`);
    const t0 = Date.now();
    const child = spawn(cmd, args, { cwd, env: env || process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (d) => { process.stdout.write(d); out.write(d); output += d; });
    child.stderr.on('data', (d) => { process.stderr.write(d); out.write(d); output += d; });
    child.on('close', (code, signal) => {
      const ms = Date.now() - t0;
      out.write(`\n[exit code ${code}${signal ? ` signal ${signal}` : ''} after ${ms}ms]\n`);
      out.end(() => resolve({ code: code ?? 2, ms, output }));
    });
  });
}

async function httpGet(url, timeoutMs = 60000) {
  try {
    const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
    return { status: r.status, body: await r.text() };
  } catch (e) {
    return { status: 0, error: e.message };
  }
}

// ---------------------------------------------------------------- launch ----
async function launch() {
  const existing = readState();
  if (existing && (alive(existing.astroPid) || alive(existing.mockPid))) {
    log(`REFUSED: an instance from run ${existing.runId} is still recorded and alive (${STATE_FILE}). Run doctor or cleanup.`);
    return 3;
  }
  for (const p of [PORT, MOCK_PORT]) {
    const owners = listenerPids(p);
    if (owners.length) {
      log(`REFUSED: port ${p} already has a listener we did not start: ${owners.map(describePid).join(' | ')}`);
      log('Pick another port with VERIFY_PORT / VERIFY_MOCK_PORT; never kill a process this run did not start.');
      return 3;
    }
  }
  const runId = process.env.VERIFY_RUN_ID || newRunId();
  const ev = ensureDir(evidenceDirFor(runId));
  const logs = ensureDir(path.join(ev, 'logs'));

  // Dependencies: app (documented `pnpm install`) and the harness's own package.
  if (!fs.existsSync(path.join(REPO_DIR, 'node_modules/.bin/astro'))) {
    log('app node_modules missing -> pnpm install --frozen-lockfile');
    const r = await runLogged('pnpm', ['install', '--frozen-lockfile'], { cwd: REPO_DIR, logFile: path.join(logs, 'pnpm-install.log') });
    if (r.code !== 0) return 2;
  }
  if (!fs.existsSync(path.join(SKILL_DIR, 'node_modules/playwright'))) {
    log('harness node_modules missing -> npm ci (skill-local package)');
    const r = await runLogged('npm', ['ci', '--no-audit', '--no-fund'], { cwd: SKILL_DIR, logFile: path.join(logs, 'harness-npm-ci.log') });
    if (r.code !== 0) return 2;
  }

  const astroDirExisted = fs.existsSync(path.join(REPO_DIR, '.astro'));
  const mockPid = spawnDetached(process.execPath, [path.join(SKILL_DIR, 'lib/mock-lead-server.mjs'), '--port', String(MOCK_PORT), '--log', path.join(ev, 'mock', 'requests.jsonl')], {
    cwd: SKILL_DIR, env: process.env, logFile: path.join(logs, 'mock-server.log'),
  });
  // FORMSPREE_ENDPOINT is pinned to the mock so a real value from the shell or
  // a .env can never be used by a verification instance. The catalog is pinned to the
  // committed snapshot; the POS base URL points at the mock and the key is a canary, so no
  // verification instance can read the real POS. Production-only switches are dropped.
  const env = {
    ...process.env,
    FORMSPREE_ENDPOINT: `${MOCK_URL}/f/verify`,
    CATALOG_SOURCE: 'snapshot',
    PANCAKE_POS_BASE_URL: `${MOCK_URL}${POS_MOCK_PATH}`,
    PANCAKE_POS_SHOP_API_KEY: HARNESS_POS_KEY,
    ASTRO_TELEMETRY_DISABLED: '1',
    BROWSER: 'none',
  };
  delete env.VERCEL_ENV;
  delete env.DEPLOY_ENV;
  delete env.PUBLIC_SITE_URL;
  const wranglerDirExisted = fs.existsSync(path.join(REPO_DIR, '.wrangler'));
  let astroLog;
  let astroPid;
  if (SERVE === 'build') {
    // The production build with the pinned env (the lead endpoint and the POS base URL are read at
    // build time too), served by the production Worker under `wrangler dev`: every page is a
    // prebuilt file, so a drive never waits on a per-page compile, and _headers, _redirects and
    // the 404 page behave as deployed. The Worker's runtime variables come only from this env
    // file: passing --env-file stops wrangler from loading a developer's .dev.vars or .env.
    const build = await runLogged('pnpm', ['exec', 'astro', 'build'], { cwd: REPO_DIR, env, logFile: path.join(logs, 'serve-build.log') });
    if (build.code !== 0) {
      await killTree(mockPid);
      log(`astro build for VERIFY_SERVE=build failed (exit ${build.code}); see ${path.join(logs, 'serve-build.log')}`);
      return 2;
    }
    const runtimeEnvFile = path.join(ev, 'wrangler-runtime.env');
    fs.writeFileSync(runtimeEnvFile, ['FORMSPREE_ENDPOINT', 'CATALOG_SOURCE', 'PANCAKE_POS_BASE_URL', 'PANCAKE_POS_SHOP_API_KEY'].map((k) => `${k}=${env[k]}`).join('\n') + '\n');
    astroLog = path.join(logs, 'wrangler-dev.log');
    astroPid = spawnDetached('pnpm', [
      'exec', 'wrangler', 'dev', '--local', '--ip', HOST, '--port', String(PORT), '--env-file', runtimeEnvFile,
      '--show-interactive-dev-session=false', '--live-reload=false',
    ], { cwd: REPO_DIR, env: { ...env, WRANGLER_SEND_METRICS: 'false' }, logFile: astroLog });
  } else {
    astroLog = path.join(logs, 'astro-dev.log');
    astroPid = spawnDetached('pnpm', ['exec', 'astro', 'dev', '--host', HOST, '--port', String(PORT)], { cwd: REPO_DIR, env, logFile: astroLog });
  }
  const launchToken = process.env.VERIFY_LAUNCH_TOKEN || newLaunchToken();
  const state = { runId, launchToken, evidenceDir: ev, serve: SERVE, astroPid, mockPid, port: PORT, mockPort: MOCK_PORT, baseUrl: BASE_URL, mockUrl: MOCK_URL, gitSha: gitSha(), astroDirExisted, wranglerDirExisted, startedAt: new Date().toISOString() };
  ensureDir(STATE_DIR);
  writeJson(STATE_FILE, state);
  log(`spawned ${SERVE === 'build' ? 'wrangler dev (production build)' : 'astro dev'} pid=${astroPid} (log ${astroLog}), mock pid=${mockPid}; waiting for ready...`);

  // Ready = log line + listener owned by our tree + GET / renders the real page (catalog snapshot included).
  const t0 = Date.now();
  let ready = null;
  while (Date.now() - t0 < 120000) {
    if (!alive(astroPid)) break;
    const logText = fs.existsSync(astroLog) ? fs.readFileSync(astroLog, 'utf8') : '';
    if (logText.includes(SERVE === 'build' ? 'Ready on' : 'watching for file changes')) {
      const owned = listenerPids(PORT).filter((p) => processTree(astroPid).includes(p));
      const mockOk = (await httpGet(`${MOCK_URL}/__health`, 3000)).status === 200;
      if (owned.length && mockOk) {
        const home = await httpGet(`${BASE_URL}/`);
        if (home.status === 200 && home.body.includes(`<title>${SITE_TITLE}</title>`)) {
          ready = { ms: Date.now() - t0, listenerPids: owned };
          break;
        }
      }
    }
    await sleep(500);
  }
  if (!ready) {
    log(`NOT READY after ${Date.now() - t0}ms. Tail of ${astroLog}:`);
    console.log(fs.existsSync(astroLog) ? fs.readFileSync(astroLog, 'utf8').split('\n').slice(-30).join('\n') : '(no log)');
    writeJson(path.join(ev, 'launch.json'), { ...state, ready: false });
    return 2;
  }
  Object.assign(state, { readyMs: ready.ms, listenerPids: ready.listenerPids });
  writeJson(STATE_FILE, state);
  writeJson(path.join(ev, 'launch.json'), { ...state, ready: true });
  log(`READY in ${ready.ms}ms at ${BASE_URL} (run ${runId}); evidence -> ${ev}`);
  return 0;
}

// ---------------------------------------------------------------- doctor ----
async function doctor() {
  const s = readState();
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });
  add('state-file', s, s ? STATE_FILE : `missing ${STATE_FILE} (run launch)`);
  if (s) {
    add('astro-process-alive', alive(s.astroPid), describePid(s.astroPid));
    add('mock-process-alive', alive(s.mockPid), describePid(s.mockPid));
    const lp = listenerPids(s.port);
    add('port-owned-by-us', lp.length && lp.every((p) => alive(s.astroPid) && processTree(s.astroPid).includes(p)), { port: s.port, listeners: lp.map(describePid) });
    const mlp = listenerPids(s.mockPort);
    add('mock-port-owned-by-us', mlp.length && mlp.every((p) => alive(s.mockPid) && processTree(s.mockPid).includes(p)), { port: s.mockPort, listeners: mlp });
    const home = await httpGet(`${s.baseUrl}/`);
    add('home-renders', home.status === 200 && home.body?.includes(`<title>${SITE_TITLE}</title>`), { status: home.status, error: home.error });
    const mh = await httpGet(`${s.mockUrl}/__health`, 3000);
    add('mock-health', mh.status === 200 && mh.body.includes('verify-noithatminhphuc-mock-lead'), mh.body || mh.error);
    const sha = gitSha();
    add('same-build-revision', sha === s.gitSha, { launched: s.gitSha, now: sha });
  }
  let astroVersion = null;
  try {
    astroVersion = readJson(path.join(REPO_DIR, 'node_modules/astro/package.json')).version;
  } catch {
    astroVersion = null;
  }
  add('astro-installed', Boolean(astroVersion), astroVersion || 'node_modules/astro missing');
  try {
    const { chromium } = await import('playwright');
    const exe = chromium.executablePath();
    add('playwright-chromium', fs.existsSync(exe), exe);
  } catch (e) {
    add('playwright-chromium', false, e.message);
  }
  const ok = checks.every((c) => c.ok);
  for (const c of checks) log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name} ${typeof c.detail === 'string' ? c.detail : JSON.stringify(c.detail)}`);
  if (s) writeJson(path.join(s.evidenceDir, 'doctor.json'), { at: new Date().toISOString(), ok, checks });
  log(ok ? 'doctor: instance is worth driving' : 'doctor: DO NOT DRIVE this instance');
  return ok ? 0 : 2;
}

// ----------------------------------------------------------------- drive ----
async function drive(names) {
  const s = readState();
  if (!s || !alive(s.astroPid)) {
    log('no live instance recorded; run launch (and doctor) first');
    return 2;
  }
  const list = !names.length || names.includes('all') ? FEATURES : names;
  const unknown = list.filter((n) => !FEATURES.includes(n));
  if (unknown.length) {
    log(`unknown feature(s): ${unknown.join(', ')}; known: ${FEATURES.join(', ')}`);
    return 2;
  }
  const { launchBrowser } = await import('../lib/browser.mjs');
  const { request: pwRequest } = await import('playwright');
  const browser = await launchBrowser();
  const request = await pwRequest.newContext();
  const results = [];
  let harnessError = false;
  for (const name of list) {
    const dir = ensureDir(path.join(s.evidenceDir, name));
    const netlog = [];
    const mod = await import(`../drives/${name}.mjs`);
    log(`drive ${name} -> ${dir}`);
    const t0 = Date.now();
    let checks;
    try {
      checks = await mod.run({ browser, dir, netlog, request, runId: s.runId });
    } catch (e) {
      harnessError = true;
      log(`HARNESS ERROR in ${name}: ${e.stack}`);
      writeJson(path.join(dir, 'result.json'), { feature: name, harnessError: e.stack, ms: Date.now() - t0 });
      writeJson(path.join(dir, 'network.json'), netlog);
      results.push({ feature: name, pass: false, harnessError: e.message });
      continue;
    }
    writeJson(path.join(dir, 'network.json'), netlog);
    const summary = { ...checks.summary(), ms: Date.now() - t0, entryBaseUrl: s.baseUrl, runId: s.runId };
    writeJson(path.join(dir, 'result.json'), { ...summary, checks: checks.list });
    log(`${name}: ${summary.pass ? 'PASS' : 'FAIL'} (${summary.passed}/${summary.total} passed, ${summary.failed} failed, ${summary.observations} observations)`);
    results.push(summary);
  }
  await request.dispose();
  await browser.close();
  writeJson(path.join(s.evidenceDir, `drive-summary-${list.join('+')}.json`), results);
  if (harnessError) return 2;
  return results.every((r) => r.pass) ? 0 : 1;
}

// ---------------------------------------------------------- static-check ----
async function staticCheck() {
  const s = readState();
  const ev = s ? s.evidenceDir : ensureDir(evidenceDirFor(process.env.VERIFY_RUN_ID || newRunId()));
  const r = await runLogged('pnpm', ['run', 'check'], { cwd: REPO_DIR, logFile: path.join(ev, 'logs', 'static-check.log') });
  writeJson(path.join(ev, 'static-check.json'), { command: 'pnpm run check', exitCode: r.code, ms: r.ms });
  return r.code === 0 ? 0 : 1;
}

// ---------------------------------------------------------- static-build ----
// The production build from the committed snapshot, then the tests on its static output.
// Env is pinned: no POS key, no DEPLOY_ENV/VERCEL_ENV, no PUBLIC_SITE_URL from the shell.
async function staticBuild() {
  const s = readState();
  const ev = s ? s.evidenceDir : ensureDir(evidenceDirFor(process.env.VERIFY_RUN_ID || newRunId()));
  const env = { ...process.env, CATALOG_SOURCE: 'snapshot', ASTRO_TELEMETRY_DISABLED: '1' };
  for (const k of ['PANCAKE_POS_SHOP_API_KEY', 'PANCAKE_POS_BASE_URL', 'VERCEL_ENV', 'DEPLOY_ENV', 'PUBLIC_SITE_URL']) delete env[k];
  const buildLog = path.join(ev, 'logs', 'static-build.log');
  const testLog = path.join(ev, 'logs', 'static-test-dist.log');
  const build = await runLogged('pnpm', ['build'], { cwd: REPO_DIR, env, logFile: buildLog });
  const tests = build.code === 0 ? await runLogged('pnpm', ['test:dist'], { cwd: REPO_DIR, env, logFile: testLog }) : null;
  // Counts come from this run's own output. The log file is appended to (a reused
  // VERIFY_RUN_ID keeps earlier runs in it), so reading it back could pick an old summary.
  // node --test prints `ℹ tests N` (spec reporter, maybe colored) or `# tests N` (TAP, the default
  // when CI=true); only summary lines starting a line count, so `# Subtest: ...` never matches.
  const count = (k) => {
    const all = tests ? [...tests.output.matchAll(new RegExp(`^(?:\\x1b\\[[0-9;]*m)*(?:ℹ|#) ${k} (\\d+)`, 'gm'))] : [];
    return all.length ? Number(all.at(-1)[1]) : null;
  };
  const testDist = tests ? { command: 'pnpm test:dist', exitCode: tests.code, ms: tests.ms, tests: count('tests'), pass: count('pass'), fail: count('fail'), cancelled: count('cancelled'), skipped: count('skipped') } : null;
  // A zero exit is not enough: a test glob that matches nothing (or files git never tracked)
  // runs 0 tests and exits 0. Require at least one test, all passing, none skipped or cancelled.
  const testsOk = !!testDist && testDist.exitCode === 0 && testDist.tests > 0 && testDist.pass === testDist.tests && testDist.fail === 0 && testDist.skipped === 0 && !(testDist.cancelled > 0);
  if (testDist && testDist.exitCode === 0 && !testsOk) log(`static-build: pnpm test:dist exited 0 but ran tests=${testDist.tests} pass=${testDist.pass} fail=${testDist.fail} cancelled=${testDist.cancelled} skipped=${testDist.skipped}; counted as fail`);
  writeJson(path.join(ev, 'static-build.json'), {
    build: { command: 'pnpm build', exitCode: build.code, ms: build.ms },
    testDist: testDist ?? 'not run (build failed)',
  });
  return build.code === 0 && testsOk ? 0 : 1;
}

// --------------------------------------------------------------- cleanup ----
async function cleanup() {
  const s = readState();
  if (!s) {
    const busy = [PORT, MOCK_PORT].map((p) => ({ port: p, listeners: listenerPids(p).map(describePid) }));
    log(`no recorded instance in ${STATE_FILE}; nothing to stop. Port status: ${JSON.stringify(busy)}`);
    log('Listeners above (if any) were not started by this harness and are left alone.');
    return 0;
  }
  // prove passes its own token; a recorded instance with another token belongs to someone else.
  const token = process.env.VERIFY_LAUNCH_TOKEN;
  if (token && s.launchToken !== token) {
    log(`REFUSED cleanup: recorded instance (run ${s.runId}) was not launched by this process; leaving it alone.`);
    return 3;
  }
  const astro = await killTree(s.astroPid, s.listenerPids || []);
  const mock = await killTree(s.mockPid);
  const portsFree = { [s.port]: listenerPids(s.port), [s.mockPort]: listenerPids(s.mockPort) };
  let removedAstroDir = false;
  if (!s.astroDirExisted && fs.existsSync(path.join(REPO_DIR, '.astro'))) {
    fs.rmSync(path.join(REPO_DIR, '.astro'), { recursive: true, force: true }); // generated by `astro dev`, gitignored
    removedAstroDir = true;
  }
  // `wrangler dev` (VERIFY_SERVE=build) keeps its local state in .wrangler/ (gitignored).
  if (s.serve === 'build' && !s.wranglerDirExisted) fs.rmSync(path.join(REPO_DIR, '.wrangler'), { recursive: true, force: true });
  fs.rmSync(STATE_FILE, { force: true });
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : files.push(p); } };
  walk(s.evidenceDir);
  const ok = !astro.survivors.length && !mock.survivors.length && Object.values(portsFree).every((l) => !l.length);
  const report = { at: new Date().toISOString(), runId: s.runId, astro, mock, listenersAfter: portsFree, removedAstroDir, stateFileRemoved: !fs.existsSync(STATE_FILE), evidenceDir: s.evidenceDir, evidenceFilesRetained: files.length, ok };
  writeJson(path.join(s.evidenceDir, 'cleanup.json'), report);
  log(`cleanup ${ok ? 'ok' : 'INCOMPLETE'}: signalled ${[...astro.signalled, ...mock.signalled].map((x) => `${x.pid}:${x.signal}`).join(' ')}; ports free: ${JSON.stringify(portsFree)}; evidence retained: ${files.length} files in ${s.evidenceDir}`);
  return ok ? 0 : 2;
}

// ----------------------------------------------------------------- prove ----
async function prove(featureArgs) {
  const runId = process.env.VERIFY_RUN_ID || newRunId();
  const launchToken = newLaunchToken();
  const ev = evidenceDirFor(runId);
  // The launch step logs to a scratch dir: a refused launch means a live session may own this
  // run's evidence dir (same VERIFY_RUN_ID and VERIFY_EVIDENCE_DIR), so a refused prove creates
  // and writes nothing there. Past the refusal, the launch log moves into the evidence dir.
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-prove-'));
  let logRoot = scratch;
  const env = { ...process.env, VERIFY_RUN_ID: runId, VERIFY_LAUNCH_TOKEN: launchToken };
  const steps = [];
  const t0 = Date.now();
  const step = async (name, args) => {
    log(`=== step ${name}: bin/verify.mjs ${args.join(' ')}`);
    const rel = `logs/step-${steps.length + 1}-${name}.log`;
    const r = await runLogged(process.execPath, [SELF, ...args], { cwd: SKILL_DIR, env, logFile: path.join(logRoot, rel) });
    steps.push({ name, command: `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs ${args.join(' ')}`, exitCode: r.code, ms: r.ms, log: rel });
    return r.code;
  };
  const weOwnState = () => readState()?.launchToken === launchToken;
  let launchedByThisProcess = false;
  let refused = false;
  try {
    const lc = await step('launch', ['launch']);
    // A live instance we did not start is a refusal. runId matching is not ownership:
    // the default runId used to collide within the same second.
    if (lc === 3) {
      refused = true;
    } else {
      const launchLog = steps[0].log;
      ensureDir(path.join(ev, 'logs'));
      fs.appendFileSync(path.join(ev, launchLog), fs.readFileSync(path.join(scratch, launchLog)));
      logRoot = ev;
      launchedByThisProcess = weOwnState();
      if (lc === 0) {
        const dc = await step('doctor', ['doctor']);
        if (dc === 0) {
          for (const f of featureArgs.length ? featureArgs : FEATURES) await step(`drive-${f}`, ['drive', f]);
        }
      }
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
    if (!refused && launchedByThisProcess && weOwnState()) await step('cleanup', ['cleanup']);
  }
  // Static steps run after cleanup: `astro build` must not share the project with `astro dev`.
  // A refused prove builds nothing (the other session's `astro dev` still uses the project)
  // and writes no report: the evidence dir of this run ID may be that session's.
  if (refused) {
    log(`launch refused: another instance is recorded; static steps not run, that instance left alone, nothing written to ${ev}`);
    return 3;
  }
  if (process.env.VERIFY_SKIP_STATIC === '1') {
    log('VERIFY_SKIP_STATIC=1: static-check and static-build not run; prove cannot pass without them');
  } else {
    await step('static-check', ['static-check']);
    await step('static-build', ['static-build']);
  }
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : files.push(path.relative(ev, p)); } };
  walk(ev);
  const pngs = files.filter((f) => f.endsWith('.png'));
  const get = (n) => steps.find((x) => x.name === n);
  const drives = steps.filter((x) => x.name.startsWith('drive-'));
  const verdict = (n) => (get(n) ? (get(n).exitCode === 0 ? 'pass' : 'fail') : 'not run');
  const result = {
    runId, evidenceDir: ev, wallClockMs: Date.now() - t0, steps,
    harnessCompleted: get('launch')?.exitCode === 0 && get('doctor')?.exitCode === 0 && drives.every((d) => d.exitCode !== 2) && get('cleanup')?.exitCode === 0,
    features: Object.fromEntries(drives.map((d) => [d.name.slice(6), d.exitCode === 0 ? 'pass' : d.exitCode === 1 ? 'fail (app checks failed)' : 'harness-error'])),
    staticCheck: verdict('static-check'),
    staticBuild: verdict('static-build'),
    evidenceSurvivedCleanup: files.length > 0 && pngs.length > 0, evidenceFiles: files.length, screenshots: pngs.length,
  };
  writeJson(path.join(ev, 'prove.json'), result);
  log(`prove done in ${result.wallClockMs}ms: harnessCompleted=${result.harnessCompleted} features=${JSON.stringify(result.features)} static=${result.staticCheck} static-build=${result.staticBuild} evidence=${files.length} files (${pngs.length} png) in ${ev}`);
  if (!result.harnessCompleted || !result.evidenceSurvivedCleanup) return 2;
  const featuresPass = Object.values(result.features).every((v) => v === 'pass');
  const staticPass = result.staticCheck === 'pass' && result.staticBuild === 'pass';
  return featuresPass && staticPass ? 0 : 1;
}

// ------------------------------------------------------------------ main ----
const [cmd, ...rest] = process.argv.slice(2);
const commands = { launch, doctor, drive: () => drive(rest), 'static-check': staticCheck, 'static-build': staticBuild, cleanup, prove: () => prove(rest) };
if (!commands[cmd]) {
  console.log(`usage: verify.mjs <launch|doctor|drive [${FEATURES.join('|')}|all]|static-check|static-build|cleanup|prove [features...]>
env: VERIFY_PORT (default 4377) VERIFY_MOCK_PORT (4378) VERIFY_STATE_DIR (default ${path.join(SKILL_DIR, '.state')}) VERIFY_EVIDENCE_DIR (default ${path.join(SKILL_DIR, 'runs')}) VERIFY_SKIP_STATIC=1 (skips static steps; prove then exits 1)`);
  process.exit(cmd ? 2 : 0);
}
process.exitCode = await commands[cmd]();
