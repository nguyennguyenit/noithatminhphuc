// Daily crons: the rebuild cron calls the Deploy Hook; the freshness cron reads the live
// /build-info.json and alerts on Telegram when the catalog is stale or unreadable.
// Acceptance: reports/fable-acceptance-dot3.md D6 (vercel.json, rebuild cron), D7 (freshness).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FUTURE_SKEW_MS, MAX_CATALOG_AGE_MS, assessFreshness, freshnessAlertText } from '../src/lib/rebuild/freshness.ts';
import { isDailySchedule, runFreshnessCron, runRebuildCron } from '../src/lib/rebuild/cron.ts';
import * as rebuildRoute from '../src/pages/api/rebuild-cron.ts';
import * as freshnessRoute from '../src/pages/api/freshness-cron.ts';
import { startLoopback, captureConsole } from './helpers/loopback-server.mjs';
import { wranglerConfig } from './helpers/wrangler-config.mjs';

const CRON = 'CRON-CANARY-0123456789abcdefghijkl';
const HOOK_PATH = '/v1/integrations/deploy/prj_HOOKCANARY/HOOK-CANARY-TOKEN';
const H = 3600 * 1000;
const NOW = new Date('2026-12-02T00:10:00.000Z');
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

const info = (catalogFetchedAt, extra = {}) => ({
  schemaVersion: 1,
  builtAt: catalogFetchedAt,
  catalogSource: 'live',
  catalogFetchedAt,
  catalogHash: 'a'.repeat(64),
  variationCount: 101,
  models: [{ slug: 'ghe-bar-90cm', priceFrom: 240000 }],
  ...extra,
});
const ago = (ms) => new Date(NOW.getTime() - ms).toISOString();

test('the two daily crons are declared in wrangler.jsonc only, none in vercel.json', () => {
  // One cron source, shipped with the code: Cloudflare Cron Triggers. vercel.json keeps none, so
  // a Vercel project that still builds main never runs them a second time.
  assert.equal(vercel.crons, undefined);
  assert.deepEqual(wranglerConfig().triggers.crons, ['0 20 * * *', '0 0 * * *']);
  for (const c of wranglerConfig().triggers.crons) assert.ok(isDailySchedule(c), c);
  assert.equal(isDailySchedule('*/15 * * * *'), false);
  assert.equal(isDailySchedule('0 * * * *'), false);
  assert.equal(isDailySchedule('0 24 * * *'), false);
  assert.equal(isDailySchedule('60 1 * * *'), false);
  assert.equal(isDailySchedule('0 20 * * 1'), false);
  assert.equal(isDailySchedule('0 20 * * *'), true);
});

test('freshness thresholds: 26 h, 5 min future skew', () => {
  assert.equal(MAX_CATALOG_AGE_MS, 26 * H);
  assert.equal(FUTURE_SKEW_MS, 5 * 60 * 1000);
  const at = (fetchedAt) => assessFreshness({ ok: true, info: info(fetchedAt) }, NOW).state;
  assert.equal(at(ago(2 * H)), 'fresh');
  assert.equal(at(ago(26 * H)), 'fresh');
  assert.equal(at(ago(26 * H + 1)), 'stale');
  assert.equal(at(ago(27 * H)), 'stale');
  assert.equal(at(ago(-4 * 60 * 1000)), 'fresh');
  assert.equal(at(ago(-6 * 60 * 1000)), 'unreadable');
  assert.deepEqual(assessFreshness({ ok: false, reason: 'http-404' }, NOW), { state: 'unreadable', reason: 'http-404' });
});

test('alert text: the stale message names the build, the fetch time, the age and the source; unreadable differs', () => {
  const stale = freshnessAlertText(assessFreshness({ ok: true, info: info(ago(27 * H)) }, NOW));
  assert.match(stale, /build catalog không lên live/);
  assert.match(stale, /kiểm log Vercel/);
  assert.ok(stale.includes(ago(27 * H)));
  assert.match(stale, /27/);
  assert.match(stale, /live/);
  const unreadable = freshnessAlertText({ state: 'unreadable', reason: 'http-404' });
  assert.match(unreadable, /http-404/);
  assert.ok(!unreadable.includes('build catalog không lên live'));
  assert.ok(stale.length <= 4096 && unreadable.length <= 4096);
});

// ---- route handlers (real route modules, env read from process.env at request time) ----

const ENV_KEYS = ['CRON_SECRET', 'DEPLOY_HOOK_URL', 'VERCEL_DEPLOY_HOOK_URL', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'TELEGRAM_API_BASE_URL', 'BUILD_INFO_URL'];
let hook;
let tg;
let site;
let siteResponse;
const saved = {};

before(async () => {
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  hook = await startLoopback(() => ({ status: 201, body: { job: { state: 'PENDING' } } }));
  tg = await startLoopback(() => ({ status: 200, body: { ok: true } }));
  site = await startLoopback(() => siteResponse());
});
after(async () => {
  for (const k of ENV_KEYS) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
  await Promise.all([hook.close(), tg.close(), site.close()]);
});
beforeEach(() => {
  process.env.CRON_SECRET = CRON;
  process.env.DEPLOY_HOOK_URL = hook.origin + HOOK_PATH;
  delete process.env.VERCEL_DEPLOY_HOOK_URL;
  process.env.TELEGRAM_BOT_TOKEN = 'TG-CANARY';
  process.env.TELEGRAM_CHAT_ID = 'CHAT-CANARY';
  process.env.TELEGRAM_API_BASE_URL = tg.origin;
  process.env.BUILD_INFO_URL = `${site.origin}/build-info.json`;
  siteResponse = () => ({ status: 200, body: info(new Date(Date.now() - 2 * H).toISOString()) });
  hook.requests.length = 0;
  tg.requests.length = 0;
  site.requests.length = 0;
});

const req = (url, headers = {}, method = 'GET') => new Request(`https://www.noithatminhphuc.com${url}`, { method, headers });
const bearer = (s = CRON) => ({ authorization: `Bearer ${s}` });

test('route modules: on-demand, GET only', () => {
  for (const mod of [rebuildRoute, freshnessRoute]) {
    assert.equal(mod.prerender, false);
    assert.equal(typeof mod.GET, 'function');
    for (const m of ['POST', 'PUT', 'DELETE', 'ALL']) assert.equal(mod[m], undefined);
  }
});

test('rebuild cron: secret missing/short → 503, missing/wrong Bearer → 401, right Bearer → hook called', async () => {
  for (const value of [undefined, 'short']) {
    if (value === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = value;
    const res = await rebuildRoute.GET({ request: req('/api/rebuild-cron', bearer(value ?? CRON)) });
    assert.equal(res.status, 503);
  }
  process.env.CRON_SECRET = CRON;
  for (const headers of [{}, bearer('CRON-CANARY-0123456789abcdefghijkX'), { authorization: CRON }, { 'x-vercel-cron-schedule': '0 20 * * *', 'user-agent': 'vercel-cron/1.0' }]) {
    const res = await rebuildRoute.GET({ request: req('/api/rebuild-cron', headers) });
    assert.equal(res.status, 401);
  }
  assert.equal(hook.requests.length, 0);

  const { result: res, lines } = await captureConsole(() => rebuildRoute.GET({ request: req('/api/rebuild-cron', bearer()) }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(hook.requests.length, 1);
  assert.equal(hook.requests[0].path, HOOK_PATH);
  const second = await rebuildRoute.GET({ request: req('/api/rebuild-cron', bearer()) });
  assert.equal(second.status, 200);
  assert.equal(hook.requests.length, 2);
  for (const l of lines) assert.ok(!/HOOK|CRON-CANARY/.test(l), l);
  assert.equal(tg.requests.length + site.requests.length, 0, 'the rebuild cron does not scan freshness');
});

test('rebuild cron: hook failure → 502; hook URL missing → 503; VERCEL_DEPLOY_HOOK_URL is the fallback', async () => {
  const bad = await startLoopback(() => ({ status: 500 }));
  try {
    process.env.DEPLOY_HOOK_URL = bad.origin + HOOK_PATH;
    process.env.VERCEL_DEPLOY_HOOK_URL = hook.origin + HOOK_PATH;
    const res = await rebuildRoute.GET({ request: req('/api/rebuild-cron', bearer()) });
    assert.equal(res.status, 502, 'DEPLOY_HOOK_URL is used first');
    assert.ok(!(await res.text()).includes('HOOK'));
    assert.equal(hook.requests.length, 0);
  } finally {
    await bad.close();
  }
  delete process.env.DEPLOY_HOOK_URL;
  assert.equal((await rebuildRoute.GET({ request: req('/api/rebuild-cron', bearer()) })).status, 200);
  assert.equal(hook.requests.length, 1, 'VERCEL_DEPLOY_HOOK_URL alone is used');
  delete process.env.VERCEL_DEPLOY_HOOK_URL;
  assert.equal((await rebuildRoute.GET({ request: req('/api/rebuild-cron', bearer()) })).status, 503);
});

test('freshness cron: auth and configuration first', async () => {
  delete process.env.CRON_SECRET;
  assert.equal((await freshnessRoute.GET({ request: req('/api/freshness-cron', bearer()) })).status, 503);
  process.env.CRON_SECRET = CRON;
  assert.equal((await freshnessRoute.GET({ request: req('/api/freshness-cron') })).status, 401);
  assert.equal((await freshnessRoute.GET({ request: req('/api/freshness-cron', bearer('x'.repeat(40))) })).status, 401);
  for (const k of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID']) {
    const keep = process.env[k];
    delete process.env[k];
    const res = await freshnessRoute.GET({ request: req('/api/freshness-cron', bearer()) });
    assert.equal(res.status, 503, `${k} missing (even when the catalog is fresh)`);
    assert.equal(await res.text(), 'alert-not-configured');
    process.env[k] = keep;
  }
  assert.equal(tg.requests.length, 0);
  assert.equal(site.requests.length, 0);
});

test('freshness cron: fresh → 200, no message; never calls the Deploy Hook', async () => {
  const res = await freshnessRoute.GET({ request: req('/api/freshness-cron', { ...bearer(), host: 'evil.test', 'x-forwarded-host': 'evil.test' }) });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(site.requests.length, 1, 'read the configured build-info URL, not one derived from Host');
  assert.equal(site.requests[0].path, '/build-info.json');
  assert.equal(tg.requests.length, 0);
  assert.equal(hook.requests.length, 0);
});

test('freshness cron: stale → exactly one Telegram message', async () => {
  siteResponse = () => ({ status: 200, body: info(new Date(Date.now() - 27 * H).toISOString()) });
  const res = await freshnessRoute.GET({ request: req('/api/freshness-cron', bearer()) });
  assert.equal(res.status, 200);
  assert.equal(tg.requests.length, 1);
  assert.equal(tg.requests[0].path, '/botTG-CANARY/sendMessage');
  const body = JSON.parse(tg.requests[0].body);
  assert.equal(body.chat_id, 'CHAT-CANARY');
  assert.match(body.text, /build catalog không lên live/);
  assert.equal(hook.requests.length, 0);
});

test('freshness cron: unreadable build-info (404, HTML, timeout-free cases) → one message with the reason', async () => {
  for (const [respond, reason] of [[() => ({ status: 404 }), 'http-404'], [() => ({ status: 200, body: '<html></html>' }), 'not-json'], [() => ({ status: 200, body: { schemaVersion: 2 } }), 'invalid-shape']]) {
    siteResponse = respond;
    tg.requests.length = 0;
    const res = await freshnessRoute.GET({ request: req('/api/freshness-cron', bearer()) });
    assert.equal(res.status, 200, reason);
    assert.equal(tg.requests.length, 1, reason);
    assert.ok(JSON.parse(tg.requests[0].body).text.includes(reason));
  }
});

test('freshness cron: stale and Telegram failing → 502 alert-failed after one attempt, no token in logs', async () => {
  siteResponse = () => ({ status: 200, body: info(new Date(Date.now() - 30 * H).toISOString()) });
  const down = await startLoopback(() => ({ status: 500, body: { ok: false } }));
  try {
    process.env.TELEGRAM_API_BASE_URL = down.origin;
    const { result: res, lines } = await captureConsole(() => freshnessRoute.GET({ request: req('/api/freshness-cron', bearer()) }));
    assert.equal(res.status, 502);
    assert.equal(await res.text(), 'alert-failed');
    assert.equal(down.requests.length, 1);
    for (const l of lines) assert.ok(!l.includes('TG-CANARY'), l);
  } finally {
    await down.close();
  }
});

test('freshness cron: a foreign BUILD_INFO_URL is refused without a request', async () => {
  process.env.BUILD_INFO_URL = 'https://evil.test/build-info.json';
  const res = await freshnessRoute.GET({ request: req('/api/freshness-cron', bearer()) });
  assert.equal(res.status, 503);
  assert.equal(site.requests.length + tg.requests.length, 0);
});

// ---- the jobs without HTTP (what a scheduled handler calls): env in, { status, body } out ----

/** Runs `fn` with the global Request constructor disabled, proving the job never builds one. */
async function withoutRequest(fn) {
  const original = globalThis.Request;
  globalThis.Request = new Proxy(original, { construct: () => { throw new Error('the job built a Request'); } });
  try {
    return await fn();
  } finally {
    globalThis.Request = original;
  }
}

const jobEnv = (extra = {}) => ({
  TELEGRAM_BOT_TOKEN: 'TG-CANARY',
  TELEGRAM_CHAT_ID: 'CHAT-CANARY',
  TELEGRAM_API_BASE_URL: tg.origin,
  BUILD_INFO_URL: `${site.origin}/build-info.json`,
  ...extra,
});

test('runRebuildCron: env only, no Request and no CRON_SECRET needed → hook called once, nothing else', async () => {
  for (const k of ['CRON_SECRET', 'DEPLOY_HOOK_URL']) delete process.env[k];
  const { result, lines } = await captureConsole(() => withoutRequest(() => runRebuildCron({ env: { DEPLOY_HOOK_URL: hook.origin + HOOK_PATH }, sleep: async () => {} })));
  assert.deepEqual(result, { status: 200, body: 'rebuild requested' });
  assert.equal(hook.requests.length, 1);
  assert.equal(hook.requests[0].method, 'POST');
  assert.equal(hook.requests[0].path, HOOK_PATH);
  assert.equal(tg.requests.length + site.requests.length, 0);
  for (const l of lines) assert.ok(!l.includes('HOOK'), l);
  assert.deepEqual(await runRebuildCron({ env: {} }), { status: 503, body: 'deploy hook not configured' });
  assert.equal(hook.requests.length, 1);
});

test('runFreshnessCron: env only, no Request → fresh / stale / unreadable, never the Deploy Hook', async () => {
  for (const k of ['CRON_SECRET', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'BUILD_INFO_URL']) delete process.env[k];
  const run = () => withoutRequest(() => runFreshnessCron({ env: jobEnv({ DEPLOY_HOOK_URL: hook.origin + HOOK_PATH }), now: () => NOW }));

  siteResponse = () => ({ status: 200, body: info(ago(2 * H)) });
  assert.deepEqual(await run(), { status: 200, body: 'fresh' });
  assert.equal(tg.requests.length, 0);

  siteResponse = () => ({ status: 200, body: info(ago(27 * H)) });
  assert.deepEqual(await run(), { status: 200, body: 'stale-alerted' });
  assert.equal(tg.requests.length, 1);
  assert.match(JSON.parse(tg.requests[0].body).text, /build catalog không lên live/);

  siteResponse = () => ({ status: 404 });
  assert.deepEqual(await run(), { status: 200, body: 'unreadable-alerted' });
  assert.equal(tg.requests.length, 2);
  assert.ok(JSON.parse(tg.requests[1].body).text.includes('http-404'));

  assert.equal(site.requests.length, 3);
  assert.equal(hook.requests.length, 0);
  assert.deepEqual(await runFreshnessCron({ env: jobEnv({ TELEGRAM_CHAT_ID: '' }) }), { status: 503, body: 'alert-not-configured' });
});
