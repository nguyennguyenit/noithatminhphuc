// Cloudflare Cron Triggers -> cron jobs (src/lib/platform/scheduled.ts): each schedule of
// wrangler.jsonc runs its own job with the Worker env and no CRON_SECRET, an unknown schedule runs
// nothing, and no env value reaches the log.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CRON_JOBS, runScheduled } from '../src/lib/platform/scheduled.ts';
import { startLoopback, captureConsole } from './helpers/loopback-server.mjs';

const HOOK_PATH = '/client/v4/workers/builds/deploy_hooks/HOOK-CANARY-TOKEN';
// wrangler.jsonc: comments sit on their own lines (`//`), so dropping those lines leaves JSON.
const wrangler = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n'));

let hook;
before(async () => {
  hook = await startLoopback(() => ({ status: 200, body: { success: true } }));
});
after(() => hook.close());

const hookEnv = () => ({ DEPLOY_HOOK_URL: `${hook.origin}${HOOK_PATH}` });
const noCanary = (lines) => assert.ok(!lines.join('\n').includes('CANARY'), lines.join('\n'));

test('the mapped schedules are exactly the crons in wrangler.jsonc', () => {
  assert.deepEqual(Object.keys(CRON_JOBS).sort(), [...wrangler.triggers.crons].sort());
  assert.deepEqual(Object.fromEntries(Object.entries(CRON_JOBS).map(([c, j]) => [c, j.job])), { '0 20 * * *': 'rebuild-cron', '0 0 * * *': 'freshness-cron' });
});

test('0 20 * * * runs the rebuild job without CRON_SECRET: one Deploy Hook call', async () => {
  const before = hook.requests.length;
  // ASSETS stands in for a binding: an object in the Worker env, dropped before the job runs.
  const { result, lines } = await captureConsole(() => runScheduled('0 20 * * *', { ASSETS: { fetch() {} }, ...hookEnv() }));
  assert.deepEqual(result, { cron: '0 20 * * *', job: 'rebuild-cron', status: 200, body: 'rebuild requested' });
  assert.equal(hook.requests.length, before + 1, 'one Deploy Hook call');
  assert.equal(hook.requests.at(-1).method, 'POST');
  assert.equal(hook.requests.at(-1).path, HOOK_PATH);
  assert.ok(lines.includes('[scheduled] 0 20 * * * rebuild-cron: 200 rebuild requested'), lines.join('\n'));
  noCanary(lines);
});

test('0 20 * * * without a hook URL: 503 logged, nothing called', async () => {
  const before = hook.requests.length;
  const { result, lines } = await captureConsole(() => runScheduled('0 20 * * *', { CRON_SECRET: 'CRON-CANARY-0123456789abcdefghijkl' }));
  assert.deepEqual(result, { cron: '0 20 * * *', job: 'rebuild-cron', status: 503, body: 'deploy hook not configured' });
  assert.equal(hook.requests.length, before);
  noCanary(lines);
});

test('0 0 * * * runs the freshness job, never the Deploy Hook', async () => {
  const before = hook.requests.length;
  // No Telegram config: the freshness job answers its own 503 code.
  const { result, lines } = await captureConsole(() => runScheduled('0 0 * * *', hookEnv()));
  assert.deepEqual(result, { cron: '0 0 * * *', job: 'freshness-cron', status: 503, body: 'alert-not-configured' });
  assert.equal(hook.requests.length, before, 'the freshness cron never calls the Deploy Hook');
  noCanary(lines);
});

test('an unknown schedule runs no job and is logged', async () => {
  const before = hook.requests.length;
  for (const cron of ['*/15 * * * *', '', 'constructor', '__proto__']) {
    const { result, lines } = await captureConsole(() => runScheduled(cron, hookEnv()));
    assert.deepEqual(result, { cron, job: null, status: null, body: 'unknown-cron' });
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^\[scheduled\] unknown cron /);
    noCanary(lines);
  }
  assert.equal(hook.requests.length, before);
});

test('a failing outside call is logged as a status and a fixed code, without env values', async () => {
  const { result, lines } = await captureConsole(() =>
    runScheduled('0 0 * * *', { TELEGRAM_BOT_TOKEN: 'TG-CANARY', TELEGRAM_CHAT_ID: '1', BUILD_INFO_URL: 'http://127.0.0.1:9/build-info.json' }, () => {
      throw new TypeError('network down TG-CANARY');
    }),
  );
  assert.deepEqual(result, { cron: '0 0 * * *', job: 'freshness-cron', status: 502, body: 'alert-failed' });
  assert.ok(lines.includes('[scheduled] 0 0 * * * freshness-cron: 502 alert-failed'), lines.join('\n'));
  noCanary(lines);
});
