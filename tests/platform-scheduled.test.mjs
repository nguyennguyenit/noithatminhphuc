// Cloudflare Cron Triggers -> cron handlers (src/lib/platform/scheduled.ts): each schedule of
// wrangler.jsonc reaches its own handler with the Bearer, an unknown schedule runs nothing, a
// missing CRON_SECRET is refused by the handler, and no env value reaches the log.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CRON_JOBS, runScheduled } from '../src/lib/platform/scheduled.ts';
import { startLoopback, captureConsole } from './helpers/loopback-server.mjs';

const CRON = 'CRON-CANARY-0123456789abcdefghijkl';
const HOOK_PATH = '/v1/integrations/deploy/prj_HOOKCANARY/HOOK-CANARY-TOKEN';
// wrangler.jsonc: comments sit on their own lines (`//`), so dropping those lines leaves JSON.
const wrangler = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n'));

let hook;
before(async () => {
  hook = await startLoopback(() => ({ status: 201, body: { job: { state: 'PENDING' } } }));
});
after(() => hook.close());

// The hook variable is read under both names: today's VERCEL_DEPLOY_HOOK_URL and the planned DEPLOY_HOOK_URL.
const hookEnv = () => ({ VERCEL_DEPLOY_HOOK_URL: `${hook.origin}${HOOK_PATH}`, DEPLOY_HOOK_URL: `${hook.origin}${HOOK_PATH}` });

test('the mapped schedules are exactly the crons in wrangler.jsonc', () => {
  assert.deepEqual(Object.keys(CRON_JOBS).sort(), [...wrangler.triggers.crons].sort());
  assert.deepEqual(Object.fromEntries(Object.entries(CRON_JOBS).map(([c, j]) => [c, j.job])), { '0 20 * * *': 'rebuild-cron', '0 0 * * *': 'freshness-cron' });
});

test('0 20 * * * runs the rebuild cron: the Deploy Hook is called with the Bearer accepted', async () => {
  const before = hook.requests.length;
  const { result, lines } = await captureConsole(() => runScheduled('0 20 * * *', { CRON_SECRET: CRON, ASSETS: { fetch() {} }, ...hookEnv() }));
  assert.deepEqual(result, { cron: '0 20 * * *', job: 'rebuild-cron', status: 200, body: 'rebuild requested' });
  assert.equal(hook.requests.length, before + 1, 'one Deploy Hook call');
  assert.equal(hook.requests.at(-1).method, 'POST');
  assert.ok(!lines.join('\n').includes('CANARY'), lines.join('\n'));
});

test('0 0 * * * runs the freshness cron, not the rebuild cron', async () => {
  const before = hook.requests.length;
  // No Telegram config: the freshness handler answers its own 503 code after the Bearer passed.
  const { result, lines } = await captureConsole(() => runScheduled('0 0 * * *', { CRON_SECRET: CRON, ...hookEnv() }));
  assert.deepEqual(result, { cron: '0 0 * * *', job: 'freshness-cron', status: 503, body: 'alert-not-configured' });
  assert.equal(hook.requests.length, before, 'the freshness cron never calls the Deploy Hook');
  assert.ok(!lines.join('\n').includes('CANARY'), lines.join('\n'));
});

test('an unknown schedule runs no handler and is logged', async () => {
  const before = hook.requests.length;
  for (const cron of ['*/15 * * * *', '', 'constructor', '__proto__']) {
    const { result, lines } = await captureConsole(() => runScheduled(cron, { CRON_SECRET: CRON, ...hookEnv() }));
    assert.deepEqual(result, { cron, job: null, status: null, body: 'unknown-cron' });
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^\[scheduled\] unknown cron /);
    assert.ok(!lines[0].includes('CANARY'));
  }
  assert.equal(hook.requests.length, before);
});

test('missing or weak CRON_SECRET: both handlers refuse with 503, the hook is not called', async () => {
  const before = hook.requests.length;
  for (const secret of [undefined, '', 'short-CANARY']) {
    for (const cron of Object.keys(CRON_JOBS)) {
      const env = { ...hookEnv(), TELEGRAM_BOT_TOKEN: 'TG-CANARY', TELEGRAM_CHAT_ID: '1' };
      if (secret !== undefined) env.CRON_SECRET = secret;
      const { result, lines } = await captureConsole(() => runScheduled(cron, env));
      assert.equal(result.status, 503, `${cron} secret=${secret === undefined ? 'unset' : secret.length}`);
      assert.equal(result.body, 'not configured');
      assert.ok(!lines.join('\n').includes('CANARY'), lines.join('\n'));
    }
  }
  assert.equal(hook.requests.length, before);
});

test('a failing outside call is logged as a status and a fixed code, without env values', async () => {
  const { result, lines } = await captureConsole(() =>
    runScheduled('0 0 * * *', { CRON_SECRET: CRON, TELEGRAM_BOT_TOKEN: 'TG-CANARY', TELEGRAM_CHAT_ID: '1', BUILD_INFO_URL: 'http://127.0.0.1:9/build-info.json' }, () => {
      throw new TypeError('network down TG-CANARY');
    }),
  );
  assert.deepEqual(result, { cron: '0 0 * * *', job: 'freshness-cron', status: 502, body: 'alert-failed' });
  assert.ok(lines.some((l) => l === '[scheduled] 0 0 * * * freshness-cron: 502 alert-failed'), lines.join('\n'));
  assert.ok(!lines.join('\n').includes('CANARY'), lines.join('\n'));
});
