// Cloudflare Cron Triggers -> cron jobs (src/lib/platform/scheduled.ts): each schedule of
// wrangler.jsonc runs its own job with the Worker env and no CRON_SECRET; the Worker's
// `scheduled` handler (handleScheduled) resolves only on success and rejects on an unknown
// schedule or an error status, so Cloudflare records the run as failed; no env value reaches
// the log or the error.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { CRON_JOBS, ScheduledJobError, handleScheduled, runScheduled } from '../src/lib/platform/scheduled.ts';
import { startLoopback, captureConsole } from './helpers/loopback-server.mjs';
import { wranglerConfig } from './helpers/wrangler-config.mjs';

const HOOK_PATH = '/client/v4/workers/builds/deploy_hooks/HOOK-CANARY-TOKEN';
const wrangler = wranglerConfig();

let hook;
let failingHook;
before(async () => {
  hook = await startLoopback(() => ({ status: 200, body: { success: true } }));
  failingHook = await startLoopback(() => ({ status: 502, body: 'bad gateway' }));
});
after(async () => {
  await hook.close();
  await failingHook.close();
});

const hookEnv = (h = hook) => ({ DEPLOY_HOOK_URL: `${h.origin}${HOOK_PATH}` });
const noCanary = (text) => assert.ok(!text.includes('CANARY'), text);

/** Runs the Worker's scheduled handler as Cloudflare would: returns how it settled and what waitUntil got. */
async function runHandler(cron, env, fetchImpl) {
  const waited = [];
  const ctx = { waitUntil: (p) => waited.push(p) };
  const { result, lines } = await captureConsole(async () => {
    const returned = handleScheduled({ cron }, env, ctx, fetchImpl);
    assert.equal(waited.length, 1, 'the run is handed to ctx.waitUntil');
    assert.equal(waited[0], returned, 'the same promise is returned');
    try {
      await returned;
      return { ok: true };
    } catch (error) {
      return { ok: false, error };
    }
  });
  return { ...result, lines };
}

function assertFailed(run, message) {
  assert.equal(run.ok, false, 'the scheduled handler rejects');
  assert.ok(run.error instanceof ScheduledJobError, String(run.error));
  assert.equal(run.error.message, message);
  noCanary(run.error.message);
  noCanary(run.lines.join('\n'));
}

test('the mapped schedules are exactly the crons in wrangler.jsonc', () => {
  assert.deepEqual(Object.keys(CRON_JOBS).sort(), [...wrangler.triggers.crons].sort());
  assert.deepEqual(Object.fromEntries(Object.entries(CRON_JOBS).map(([c, j]) => [c, j.job])), { '0 20 * * *': 'rebuild-cron', '0 0 * * *': 'freshness-cron' });
});

test('0 20 * * * runs the rebuild job without CRON_SECRET: one Deploy Hook call, handler resolves', async () => {
  const before = hook.requests.length;
  // ASSETS stands in for a binding: an object in the Worker env, dropped before the job runs.
  const run = await runHandler('0 20 * * *', { ASSETS: { fetch() {} }, ...hookEnv() });
  assert.equal(run.ok, true, String(run.error));
  assert.equal(hook.requests.length, before + 1, 'one Deploy Hook call');
  assert.equal(hook.requests.at(-1).method, 'POST');
  assert.equal(hook.requests.at(-1).path, HOOK_PATH);
  assert.ok(run.lines.includes('[scheduled] 0 20 * * * rebuild-cron: 200 rebuild requested'), run.lines.join('\n'));
  noCanary(run.lines.join('\n'));
});

test('0 20 * * * without a hook URL: the handler rejects (503), nothing called', async () => {
  const before = hook.requests.length;
  const run = await runHandler('0 20 * * *', { CRON_SECRET: 'CRON-CANARY-0123456789abcdefghijkl' });
  assertFailed(run, '0 20 * * * rebuild-cron: 503 deploy hook not configured');
  assert.equal(hook.requests.length, before);
});

test('0 20 * * * with the Deploy Hook answering 502: the handler rejects', async () => {
  const run = await runHandler('0 20 * * *', hookEnv(failingHook));
  assertFailed(run, '0 20 * * * rebuild-cron: 502 deploy hook failed');
  assert.ok(failingHook.requests.length >= 1, 'positive control: the failing hook was called');
});

test('0 0 * * * runs the freshness job, never the Deploy Hook; not configured rejects', async () => {
  const before = hook.requests.length;
  // No Telegram config: the freshness job answers its own 503 code.
  const result = await captureConsole(() => runScheduled('0 0 * * *', hookEnv()));
  assert.deepEqual(result.result, { cron: '0 0 * * *', job: 'freshness-cron', status: 503, body: 'alert-not-configured' });
  const run = await runHandler('0 0 * * *', hookEnv());
  assertFailed(run, '0 0 * * * freshness-cron: 503 alert-not-configured');
  assert.equal(hook.requests.length, before, 'the freshness cron never calls the Deploy Hook');
});

test('an unknown schedule runs no job, is logged, and the handler rejects', async () => {
  const before = hook.requests.length;
  for (const cron of ['*/15 * * * *', '', 'constructor', '__proto__']) {
    const { result, lines } = await captureConsole(() => runScheduled(cron, hookEnv()));
    assert.deepEqual(result, { cron, job: null, status: null, body: 'unknown-cron' });
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^\[scheduled\] unknown cron /);
    const run = await runHandler(cron, hookEnv());
    assertFailed(run, `unknown cron ${JSON.stringify(cron)}`);
  }
  assert.equal(hook.requests.length, before);
});

test('a failing outside call rejects with a status and a fixed code, without env values', async () => {
  const run = await runHandler('0 0 * * *', { TELEGRAM_BOT_TOKEN: 'TG-CANARY', TELEGRAM_CHAT_ID: '1', BUILD_INFO_URL: 'http://127.0.0.1:9/build-info.json' }, () => {
    throw new TypeError('network down TG-CANARY');
  });
  assertFailed(run, '0 0 * * * freshness-cron: 502 alert-failed');
  assert.ok(run.lines.includes('[scheduled] 0 0 * * * freshness-cron: 502 alert-failed'), run.lines.join('\n'));
});
