// POST /api/pos-webhook: POS calls it when a product changes; a valid secret header plus a
// `products`-shaped body always requests a rebuild through the Deploy Hook.
// Acceptance: reports/fable-acceptance-dot3.md D4 (15 cases), D3 (secret), D5 (hook).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as route from '../src/pages/api/pos-webhook.ts';
import { handlePosWebhook, POS_WEBHOOK_HEADER } from '../src/lib/rebuild/pos-webhook.ts';
import { startLoopback, captureConsole } from './helpers/loopback-server.mjs';

const SECRET = 'WH-CANARY-0123456789abcdefghijklmn';
const HOOK_PATH = '/v1/integrations/deploy/prj_HOOKCANARY/HOOK-CANARY-TOKEN';
const PRODUCTS = readFileSync(new URL('./fixtures/pos/webhook-products-example.json', import.meta.url), 'utf8');
const INVENTORY = readFileSync(new URL('./fixtures/pos/webhook-inventory-example.json', import.meta.url), 'utf8');
const CANARIES = ['CANARY-SENSITIVE', 'WH-CANARY', 'HOOKCANARY', 'HOOK-CANARY-TOKEN'];

let hook;
let hookResponse;
const saved = {};
const allLines = [];

before(async () => {
  for (const k of ['POS_WEBHOOK_SECRET', 'DEPLOY_HOOK_URL', 'VERCEL_DEPLOY_HOOK_URL']) saved[k] = process.env[k];
  hook = await startLoopback((...a) => hookResponse(...a));
});
after(async () => {
  for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  await hook.close();
  for (const l of allLines) for (const c of CANARIES) assert.ok(!l.includes(c), `log leaked ${c}: ${l}`);
});
beforeEach(() => {
  process.env.POS_WEBHOOK_SECRET = SECRET;
  delete process.env.DEPLOY_HOOK_URL;
  process.env.VERCEL_DEPLOY_HOOK_URL = hook.origin + HOOK_PATH;
  hookResponse = () => ({ status: 201, body: { job: { id: 'j', state: 'PENDING' } } });
  hook.requests.length = 0;
});

/** A request whose body getter is spied on, to prove auth failures never read the body. */
function post(body = PRODUCTS, headers = { [POS_WEBHOOK_HEADER]: SECRET }, url = '/api/pos-webhook') {
  const request = new Request(`https://www.noithatminhphuc.com${url}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });
  let bodyRead = false;
  for (const m of ['text', 'json', 'arrayBuffer', 'formData', 'blob']) {
    const orig = request[m].bind(request);
    request[m] = () => { bodyRead = true; return orig(); };
  }
  return { request, bodyRead: () => bodyRead };
}

async function call(r, handler = (request) => route.POST({ request })) {
  const { result: res, lines } = await captureConsole(() => handler(r.request));
  allLines.push(...lines);
  const text = await res.text();
  for (const c of CANARIES) assert.ok(!text.includes(c), `response leaked ${c}`);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  return { status: res.status, text, lines };
}

test('route module: on-demand, POST only, no astro:* import, no import.meta.env', () => {
  assert.equal(route.prerender, false);
  assert.equal(typeof route.POST, 'function');
  for (const m of ['GET', 'PUT', 'DELETE', 'ALL']) assert.equal(route[m], undefined, `${m} must not be exported (Astro answers 404/405)`);
  const src = readFileSync(new URL('../src/pages/api/pos-webhook.ts', import.meta.url), 'utf8') + readFileSync(new URL('../src/lib/rebuild/pos-webhook.ts', import.meta.url), 'utf8');
  assert.ok(!/from ['"]astro:/.test(src));
  assert.ok(!/import\.meta\.env/.test(src));
  assert.equal(POS_WEBHOOK_HEADER, 'x-pos-webhook-secret');
});

test('cases 1-2: secret missing or shorter than 32 → 503, hook untouched, body unread', async () => {
  delete process.env.POS_WEBHOOK_SECRET;
  let r = post();
  assert.equal((await call(r)).status, 503);
  assert.equal(r.bodyRead(), false);
  process.env.POS_WEBHOOK_SECRET = SECRET.slice(0, 31);
  r = post(PRODUCTS, { [POS_WEBHOOK_HEADER]: SECRET.slice(0, 31) });
  assert.equal((await call(r)).status, 503);
  assert.equal(r.bodyRead(), false);
  assert.equal(hook.requests.length, 0);
});

test('cases 3-6: no header, wrong value (same or other length), secret in query or Authorization → 401, body unread', async () => {
  const wrong = `${SECRET.slice(0, -1)}X`;
  const variants = [
    post(PRODUCTS, {}),
    post(PRODUCTS, { [POS_WEBHOOK_HEADER]: wrong }),
    post(PRODUCTS, { [POS_WEBHOOK_HEADER]: SECRET.slice(1) }),
    post(PRODUCTS, { [POS_WEBHOOK_HEADER]: `${SECRET}x` }),
    post(PRODUCTS, {}, `/api/pos-webhook?secret=${SECRET}`),
    post(PRODUCTS, { authorization: SECRET }),
    post(PRODUCTS, { authorization: `Bearer ${SECRET}` }),
    post(PRODUCTS, { 'x_pos_webhook_secret': SECRET }),
  ];
  for (const r of variants) {
    assert.equal((await call(r)).status, 401);
    assert.equal(r.bodyRead(), false);
  }
  assert.equal(hook.requests.length, 0);
});

test('case 7: right secret + products body → 2xx and exactly one bodiless hook call (positive control)', async () => {
  const res = await call(post());
  assert.ok(res.status >= 200 && res.status < 300, String(res.status));
  assert.equal(hook.requests.length, 1);
  const h = hook.requests[0];
  assert.equal(h.method, 'POST');
  assert.equal(h.path, HOOK_PATH);
  assert.equal(h.body, '');
  for (const c of ['CANARY-SENSITIVE', 'WH-CANARY']) assert.ok(!JSON.stringify(h.headers).includes(c));
});

test('case 8: two webhooks in a row → two hook calls (no debounce swallowing the second price change)', async () => {
  assert.ok((await call(post())).status < 300);
  assert.ok((await call(post())).status < 300);
  assert.equal(hook.requests.length, 2);
});

test('cases 9-10: inventory body and non-product bodies → 204, no hook call, one key-only log line', async () => {
  for (const body of [INVENTORY, '', 'not json', '[]', '{"data":{"record":{"variations":{}}}}', '{"data":{"record":[]}}', '{"type":"auto_call","shop_id":1}']) {
    const res = await call(post(body));
    assert.equal(res.status, 204, body);
    const ignored = res.lines.filter((l) => /ignored/.test(l));
    assert.equal(ignored.length, 1, res.lines.join('\n'));
  }
  const inv = await call(post(INVENTORY));
  assert.match(inv.lines.join('\n'), /data/);
  assert.match(inv.lines.join('\n'), /variation_id/);
  assert.ok(!inv.lines.join('\n').includes('fx-vw-001'), 'key names only, no values');
  assert.equal(hook.requests.length, 0);
});

test('case 11: GET with the right header is not handled (no GET export) and calls nothing', async () => {
  assert.equal(route.GET, undefined);
  assert.equal(hook.requests.length, 0);
});

test('case 12: hook URL missing or not allowed → 503', async () => {
  delete process.env.VERCEL_DEPLOY_HOOK_URL;
  assert.equal((await call(post())).status, 503);
  for (const bad of ['http://evil.test/HOOK-CANARY-TOKEN', 'https://user:HOOK-CANARY-TOKEN@evil.test/x', 'https://evil.test/x#HOOK-CANARY-TOKEN']) {
    process.env.VERCEL_DEPLOY_HOOK_URL = bad;
    assert.equal((await call(post())).status, 503, 'VERCEL_DEPLOY_HOOK_URL');
    delete process.env.VERCEL_DEPLOY_HOOK_URL;
    process.env.DEPLOY_HOOK_URL = bad;
    assert.equal((await call(post())).status, 503, 'DEPLOY_HOOK_URL');
    delete process.env.DEPLOY_HOOK_URL;
  }
  assert.equal(hook.requests.length, 0);
});

test('case 12b: DEPLOY_HOOK_URL wins over VERCEL_DEPLOY_HOOK_URL', async () => {
  const other = await startLoopback(() => ({ status: 201, body: {} }));
  try {
    process.env.DEPLOY_HOOK_URL = other.origin + HOOK_PATH;
    assert.equal((await call(post())).status, 202);
    assert.equal(other.requests.length, 1);
    assert.equal(hook.requests.length, 0, 'VERCEL_DEPLOY_HOOK_URL is only the fallback');
  } finally {
    await other.close();
  }
});

test('case 13: hook answers 500 → 502 after at most 2 calls', async () => {
  hookResponse = () => ({ status: 500, body: 'boom' });
  const res = await handlePosWebhookCall({ sleep: async () => {} });
  assert.equal(res.status, 502);
  assert.ok(hook.requests.length >= 1 && hook.requests.length <= 2);
});

test('case 14: hook hangs → 502 within the injected timeout', async () => {
  hookResponse = () => 'hang';
  const started = Date.now();
  const res = await handlePosWebhookCall({ sleep: async () => {}, timeoutMs: 150 });
  assert.equal(res.status, 502);
  assert.ok(Date.now() - started < 2000);
  assert.ok(hook.requests.length >= 1);
});

test('case 15: hook answers 429 → 502 after exactly one call', async () => {
  hookResponse = () => ({ status: 429, body: { error: { code: 'rate_limited' } } });
  const res = await call(post());
  assert.equal(res.status, 502);
  assert.equal(hook.requests.length, 1);
});

function handlePosWebhookCall(deps) {
  return call(post(), (request) => handlePosWebhook(request, { env: process.env, ...deps }));
}
