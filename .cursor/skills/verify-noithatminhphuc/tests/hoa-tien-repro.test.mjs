// Regression tests = Hoa Tiên's repro recipes, copied verbatim from:
//   https://github.com/nguyennguyenit/noithatminhphuc/pull/1#issuecomment-7296082263  (bugs 1, 2 different-runId, 3)
//   https://github.com/nguyennguyenit/noithatminhphuc/pull/1#issuecomment-7296282901  (bug 2 same-runId)
// Do not replace these with simpler stand-ins.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SKILL_DIR, REPO_DIR } from '../lib/config.mjs';

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

function sh(script, { timeout = 180_000 } = {}) {
  return spawnSync('bash', ['-lc', script], {
    cwd: REPO_DIR,
    encoding: 'utf8',
    timeout,
    env: process.env,
  });
}

function copyFixture(name, dest) {
  fs.copyFileSync(path.join(FIXTURES, name), dest);
}

describe('Hoa Tiên repro recipes', { concurrency: 1 }, () => {
  test('bug 1 stubbed prove (comment 7296082263): static-check fail must not exit 0', { timeout: 180_000 }, () => {
    copyFixture('ntmp-stub-steps.mjs', '/tmp/ntmp-stub-steps.mjs');
    fs.rmSync('/tmp/ntmp-ev1', { recursive: true, force: true });
    const r = sh(`
SK=.cursor/skills/verify-noithatminhphuc
NODE_OPTIONS="--import /tmp/ntmp-stub-steps.mjs" VERIFY_EVIDENCE_DIR=/tmp/ntmp-ev1 VERIFY_RUN_ID=c1 \\
  node $SK/bin/verify.mjs prove; echo "PROVE EXIT=$?"
`);
    process.stdout.write(r.stdout || '');
    process.stderr.write(r.stderr || '');
    const combined = `${r.stdout || ''}${r.stderr || ''}`;
    const m = combined.match(/PROVE EXIT=(\d+)/);
    assert.ok(m, `missing PROVE EXIT in output:\n${combined}`);
    const exit = Number(m[1]);
    const provePath = '/tmp/ntmp-ev1/c1/prove.json';
    assert.equal(fs.existsSync(provePath), true, 'prove.json missing');
    const prove = JSON.parse(fs.readFileSync(provePath, 'utf8'));
    assert.equal(prove.staticCheck === 'pass' || prove.staticCheck === 'fail', true, `static-check was not run: ${prove.staticCheck}`);
    if (prove.staticCheck === 'fail') {
      assert.notEqual(exit, 0, `static=fail must not yield prove exit 0; got ${exit}`);
    }
  });

  test('bug 2 sleep stand-ins, different runId (comment 7296082263): refused prove leaves session-A alive', { timeout: 60_000 }, () => {
    const r = sh(`
SK=.cursor/skills/verify-noithatminhphuc
rm -rf $SK/.state /tmp/ntmp-evA /tmp/ntmp-evB && mkdir -p /tmp/ntmp-evA/session-A
setsid sleep 1001 & A_ASTRO=$!;  setsid sleep 1002 & A_MOCK=$!; sleep 0.2
mkdir -p $SK/.state && cat > $SK/.state/instance-4377.json <<J
{"runId":"session-A","evidenceDir":"/tmp/ntmp-evA/session-A","astroPid":$A_ASTRO,"mockPid":$A_MOCK,"port":4377,"mockPort":4378,"baseUrl":"http://127.0.0.1:4377","mockUrl":"http://127.0.0.1:4378","gitSha":"x","astroDirExisted":true,"listenerPids":[]}
J
VERIFY_EVIDENCE_DIR=/tmp/ntmp-evB VERIFY_RUN_ID=session-B node $SK/bin/verify.mjs prove; echo "PROVE EXIT=$?"
kill -0 $A_ASTRO && echo A-astro-alive || echo A-astro-KILLED; kill -0 $A_MOCK && echo A-mock-alive || echo A-mock-KILLED
kill -TERM $A_ASTRO $A_MOCK 2>/dev/null || true
`);
    process.stdout.write(r.stdout || '');
    process.stderr.write(r.stderr || '');
    const combined = `${r.stdout || ''}${r.stderr || ''}`;
    assert.match(combined, /PROVE EXIT=3/);
    assert.match(combined, /A-astro-alive/);
    assert.match(combined, /A-mock-alive/);
    assert.doesNotMatch(combined, /A-astro-KILLED/);
    assert.doesNotMatch(combined, /A-mock-KILLED/);
  });

  test('bug 2 sleep stand-ins, same runId (comment 7296282901): refused prove must not cleanup', { timeout: 60_000 }, () => {
    const r = sh(`
SK=.cursor/skills/verify-noithatminhphuc
rm -rf $SK/.state /tmp/ntmp-evS && mkdir -p /tmp/ntmp-evS/same-id
setsid sleep 2001 & A1=$!; setsid sleep 2002 & A2=$!; sleep 0.2
mkdir -p $SK/.state && cat > $SK/.state/instance-4377.json <<J
{"runId":"same-id","evidenceDir":"/tmp/ntmp-evS/same-id","astroPid":$A1,"mockPid":$A2,"port":4377,"mockPort":4378,"baseUrl":"http://127.0.0.1:4377","mockUrl":"http://127.0.0.1:4378","gitSha":"x","astroDirExisted":true,"listenerPids":[]}
J
VERIFY_EVIDENCE_DIR=/tmp/ntmp-evS VERIFY_RUN_ID=same-id node $SK/bin/verify.mjs prove; echo "PROVE EXIT=$?"
kill -0 $A1 && echo A-astro-alive || echo A-astro-KILLED; kill -0 $A2 && echo A-mock-alive || echo A-mock-KILLED
kill -TERM $A1 $A2 2>/dev/null || true
`);
    process.stdout.write(r.stdout || '');
    process.stderr.write(r.stderr || '');
    const combined = `${r.stdout || ''}${r.stderr || ''}`;
    assert.match(combined, /PROVE EXIT=3/);
    assert.match(combined, /A-astro-alive/);
    assert.match(combined, /A-mock-alive/);
    assert.doesNotMatch(combined, /A-astro-KILLED/);
    assert.doesNotMatch(combined, /A-mock-KILLED/);
    assert.equal(fs.existsSync(path.join(SKILL_DIR, '.state/instance-4377.json')), true, 'session-A state file was deleted');
    assert.equal(fs.existsSync('/tmp/ntmp-evS/same-id/cleanup.json'), false, 'cleanup.json was written into the live session evidence dir');
  });

  test('bug 3 off-origin redirect (comment 7296082263): resolvePath must not follow 4377 → localhost:4399', { timeout: 180_000 }, () => {
    copyFixture('ntmp-redirect-servers.cjs', '/tmp/ntmp-redirect-servers.cjs');
    fs.rmSync('/tmp/ntmp-ext.log', { force: true });
    const r = sh(`
SK=.cursor/skills/verify-noithatminhphuc
(cd $SK && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --no-audit --no-fund)
(node /tmp/ntmp-redirect-servers.cjs > /tmp/ntmp-ext.log 2>&1 &); sleep 0.5
(cd $SK && node --input-type=module -e "
import { request } from 'playwright'; import { resolvePath } from './lib/links.mjs';
const ctx = await request.newContext(); console.log(JSON.stringify(await resolvePath(ctx, '/san-pham'))); await ctx.dispose();")
cat /tmp/ntmp-ext.log
pkill -f /tmp/ntmp-redirect-servers.cjs 2>/dev/null || true
`);
    process.stdout.write(r.stdout || '');
    process.stderr.write(r.stderr || '');
    const combined = `${r.stdout || ''}${r.stderr || ''}`;
    const jsonLine = (r.stdout || '').split('\n').map((l) => l.trim()).find((l) => l.startsWith('{"chain"'));
    assert.ok(jsonLine, `missing resolvePath JSON:\n${combined}`);
    const result = JSON.parse(jsonLine);
    assert.equal(result.ok, false);
    assert.equal(result.offOrigin, true);
    const ext = fs.existsSync('/tmp/ntmp-ext.log') ? fs.readFileSync('/tmp/ntmp-ext.log', 'utf8') : '';
    assert.equal(ext.includes('[external origin 4399 got request]'), false, `external origin was hit:\n${ext}`);
  });
});
