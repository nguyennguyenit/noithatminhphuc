// Run: pnpm test. Every request goes to an in-process fake fetch; nothing reaches Pancake POS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePosLeadConfig, writeLeadToPos, PosLeadError, POS_DEFAULT_BASE_URL } from '../src/lib/lead/pos-lead-client.ts';

const KEY = 'KEY-CANARY-TEST';
const config = { apiKey: KEY, shopId: '407195186', baseUrl: 'http://127.0.0.1:9/api/v1' };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function fakePos(routes) {
  const calls = [];
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(String(input));
    const call = { method: init.method ?? 'GET', path: url.pathname, query: Object.fromEntries(url.searchParams), body: init.body ? JSON.parse(init.body) : undefined, signal: init.signal };
    calls.push(call);
    const route = routes.find((r) => r.method === call.method && r.match.test(call.path));
    if (!route) return json(404, { success: false });
    return route.reply(call);
  };
  return { calls, fetchImpl };
}

test('config: key required, shop id defaults to 407195186, base URL only POS or loopback', () => {
  assert.deepEqual(resolvePosLeadConfig({}), { ok: false, code: 'pos-not-configured' });
  assert.deepEqual(resolvePosLeadConfig({ PANCAKE_POS_SHOP_API_KEY: '  ' }), { ok: false, code: 'pos-not-configured' });
  assert.deepEqual(resolvePosLeadConfig({ PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_SHOP_ID: '' }), {
    ok: true,
    config: { apiKey: KEY, shopId: '407195186', baseUrl: POS_DEFAULT_BASE_URL },
  });
  assert.equal(resolvePosLeadConfig({ PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_BASE_URL: 'https://pos.pages.fm/api/v1/' }).config.baseUrl, POS_DEFAULT_BASE_URL);
  assert.equal(resolvePosLeadConfig({ PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_BASE_URL: 'http://127.0.0.1:4378/pos/' }).config.baseUrl, 'http://127.0.0.1:4378/pos');
  for (const bad of ['https://evil.test/api/v1', 'http://pos.pages.fm/api/v1', 'https://pos.pages.fm/api/v2', 'http://10.0.0.1/pos', 'http://u:p@127.0.0.1/pos', 'not a url']) {
    assert.deepEqual(resolvePosLeadConfig({ PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_BASE_URL: bad }), { ok: false, code: 'pos-config' }, bad);
  }
  assert.deepEqual(resolvePosLeadConfig({ PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_SHOP_ID: '1/../2' }), { ok: false, code: 'pos-config' });
});

test('existing customer whose phone_numbers match exactly → no create, one note on its id', async () => {
  const pos = fakePos([
    { method: 'GET', match: /\/customers$/, reply: () => json(200, { data: [
      { id: 'other', phone_numbers: ['0799169487'] },
      { id: 'cus-1', customer_id: 'global-1', phone_numbers: ['+84 799 169 486'] },
    ] }) },
    { method: 'POST', match: /\/create_note$/, reply: () => json(200, { success: true }) },
  ]);
  const r = await writeLeadToPos({ config, name: 'A', phone: '0799169486', message: 'mã MP-ABC234', fetchImpl: pos.fetchImpl });
  assert.deepEqual(r, { customerId: 'cus-1', created: false });
  assert.deepEqual(pos.calls.map((c) => `${c.method} ${c.path}`), [
    'GET /api/v1/shops/407195186/customers',
    'POST /api/v1/shops/407195186/customers/cus-1/create_note',
  ]);
  assert.equal(pos.calls[0].query.search, '0799169486');
  assert.equal(pos.calls[0].query.api_key, KEY);
  assert.deepEqual(pos.calls[1].body, { message: 'mã MP-ABC234' });
  assert.ok(pos.calls.every((c) => c.signal instanceof AbortSignal));
});

test('search hits that only partially match are ignored → create {name, phoneNumber} then note', async () => {
  const pos = fakePos([
    { method: 'GET', match: /\/customers$/, reply: () => json(200, { data: [{ id: 'near', phone_numbers: ['07991694860'] }] }) },
    { method: 'POST', match: /\/customers$/, reply: () => json(200, { success: true, data: { id: 'new-1', customer_id: 'g' } }) },
    { method: 'POST', match: /\/create_note$/, reply: () => json(200, { success: true }) },
  ]);
  const r = await writeLeadToPos({ config, name: 'Chị Lan', phone: '0799169486', message: 'm', fetchImpl: pos.fetchImpl });
  assert.deepEqual(r, { customerId: 'new-1', created: true });
  assert.deepEqual(pos.calls[1].body, { name: 'Chị Lan', phoneNumber: '0799169486' });
  assert.equal(pos.calls[2].path, '/api/v1/shops/407195186/customers/new-1/create_note');
});

async function codeOf(promise) {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof PosLeadError);
    assert.ok(!error.message.includes(KEY) && !String(error.stack).includes(KEY), 'key leaked');
    assert.ok(!error.message.includes('://') && !error.message.includes('api_key'), 'url leaked');
    assert.equal(error.cause, undefined);
    return error.code;
  }
  assert.fail('expected a PosLeadError');
}

test('HTTP errors, bad bodies, timeouts and network errors become short codes without the key', async () => {
  const write = (fetchImpl, timeoutMs) => writeLeadToPos({ config, name: 'A', phone: '0799169486', message: 'm', fetchImpl, timeoutMs });
  assert.equal(await codeOf(write(async () => json(500, { message: `bad key ${KEY}` }))), 'pos-http-500');
  assert.equal(await codeOf(write(async () => json(429, { error_code: 109 }))), 'pos-http-429');
  assert.equal(await codeOf(write(async () => new Response(null, { status: 302, headers: { location: 'https://evil.test' } }))), 'pos-http-302');
  assert.equal(await codeOf(write(async () => json(200, { data: 'nope' }))), 'pos-bad-response');
  assert.equal(await codeOf(write(async () => new Response('<html>', { status: 200 }))), 'pos-bad-response');
  assert.equal(await codeOf(write(async () => { throw new TypeError(`fetch failed http://x/?api_key=${KEY}`); })), 'pos-network');
  const hang = (_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  assert.equal(await codeOf(write(hang, 30)), 'pos-timeout');
});

test('create without id or note without success:true is a bad response', async () => {
  const noId = fakePos([
    { method: 'GET', match: /\/customers$/, reply: () => json(200, { data: [] }) },
    { method: 'POST', match: /\/customers$/, reply: () => json(200, { success: true, data: {} }) },
  ]);
  assert.equal(await codeOf(writeLeadToPos({ config, name: 'A', phone: '0799169486', message: 'm', fetchImpl: noId.fetchImpl })), 'pos-bad-response');
  const noteFails = fakePos([
    { method: 'GET', match: /\/customers$/, reply: () => json(200, { data: [{ id: 'c', phone_numbers: ['0799169486'] }] }) },
    { method: 'POST', match: /\/create_note$/, reply: () => json(200, { success: false }) },
  ]);
  assert.equal(await codeOf(writeLeadToPos({ config, name: 'A', phone: '0799169486', message: 'm', fetchImpl: noteFails.fetchImpl })), 'pos-bad-response');
});

test('customer ids must look like ids ([A-Za-z0-9_-], ≤ 64): a found odd id is ignored, a created odd id is a bad response', async () => {
  for (const odd of ['cus\nPOS: đã tạo khách 99', 'x'.repeat(65), '../1', '']) {
    const pos = fakePos([
      { method: 'GET', match: /\/customers$/, reply: () => json(200, { data: [{ id: odd, phone_numbers: ['0799169486'] }] }) },
      { method: 'POST', match: /\/customers$/, reply: () => json(200, { success: true, data: { id: 'cus_OK-1' } }) },
      { method: 'POST', match: /\/create_note$/, reply: () => json(200, { success: true }) },
    ]);
    const result = await writeLeadToPos({ config, name: 'A', phone: '0799169486', message: 'm', fetchImpl: pos.fetchImpl });
    assert.deepEqual(result, { customerId: 'cus_OK-1', created: true }, JSON.stringify(odd));
  }
  const pos = fakePos([
    { method: 'GET', match: /\/customers$/, reply: () => json(200, { data: [] }) },
    { method: 'POST', match: /\/customers$/, reply: () => json(200, { success: true, data: { id: 'bad id\n' } }) },
  ]);
  await assert.rejects(writeLeadToPos({ config, name: 'A', phone: '0799169486', message: 'm', fetchImpl: pos.fetchImpl }), (e) => e instanceof PosLeadError && e.code === 'pos-bad-response' && e.customer === null);
  assert.equal(pos.calls.filter((c) => c.path.endsWith('/create_note')).length, 0);
});
