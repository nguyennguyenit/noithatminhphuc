// Run: pnpm test. handleLead with a fake fetch: no request reaches Pancake POS or Telegram.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleLead } from '../src/lib/lead/handler.ts';
import { MemoryLeadStore } from '../src/lib/lead/store.ts';
import { registerPosWrite } from '../src/lib/lead/breaker.ts';

const KEY = 'KEY-CANARY-TEST';
const TOKEN = 'TG-CANARY-TOKEN-TEST';
const POS_BASE = 'http://127.0.0.1:4999/pos';
const TG_BASE = 'http://127.0.0.1:4998/tg';
const T0 = Date.UTC(2026, 11, 3, 3, 0, 0);
const UUID = () => crypto.randomUUID();

const ENV = {
  TELEGRAM_BOT_TOKEN: TOKEN,
  TELEGRAM_CHAT_ID: '-1001',
  TELEGRAM_API_BASE: TG_BASE,
  PANCAKE_POS_SHOP_API_KEY: KEY,
  PANCAKE_POS_SHOP_ID: '777',
  PANCAKE_POS_BASE_URL: POS_BASE,
  LEAD_POS_WRITE: 'on',
  LEAD_IP_SALT: 'salt-for-tests',
};
const POS_OFF = { ...ENV, LEAD_POS_WRITE: 'off' };

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Fake POS + Telegram. `pos` overrides per route: 'search' | 'create' | 'note' → (call) => Response. */
function fakeBackends({ pos = {}, telegram } = {}) {
  const calls = [];
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(String(input));
    const call = { url: url.href, method: init.method ?? 'GET', path: url.pathname, query: Object.fromEntries(url.searchParams), body: init.body ? JSON.parse(init.body) : undefined, signal: init.signal };
    calls.push(call);
    if (url.href.startsWith(TG_BASE)) return telegram ? telegram(call) : json(200, { ok: true, result: { message_id: calls.length } });
    if (call.method === 'GET' && call.path.endsWith('/customers')) return (pos.search ?? (() => json(200, { data: [] })))(call);
    if (call.method === 'POST' && call.path.endsWith('/customers')) return (pos.create ?? (() => json(200, { success: true, data: { id: 'new-cus' } })))(call);
    if (call.method === 'POST' && call.path.endsWith('/create_note')) return (pos.note ?? (() => json(200, { success: true })))(call);
    return json(404, {});
  };
  return {
    calls,
    fetchImpl,
    pos: () => calls.filter((c) => c.url.startsWith(POS_BASE)),
    tg: () => calls.filter((c) => c.url.startsWith(TG_BASE)),
  };
}

const lead = (extra = {}) => ({ name: 'Chị Lan', phone: '0799 169 486', note: 'cần 20 ghế', product: 'ghe-cafe-go', product_name: 'Ghế cafe gỗ', page_url: '/san-pham/ghe-cafe/ghe-cafe-go', consent: 'on', submission_id: UUID(), contact_hp_field: '', ...extra });

// Spoofable IP headers on purpose: the handler must never read them (the platform IP comes in as `clientIp`).
function jsonRequest(body, spoof = '203.0.113.7') {
  return new Request('https://noithatminhphuc.vn/api/lead', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `${spoof}, 10.0.0.1` }, body: JSON.stringify(body) });
}
function formRequest(body, spoof = '203.0.113.7') {
  return new Request('https://noithatminhphuc.vn/api/lead', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': spoof }, body: new URLSearchParams(body).toString() });
}

async function run(request, { env = ENV, backends = fakeBackends(), store = new MemoryLeadStore(), now = () => T0, posTimeoutMs, clientIp = '203.0.113.7', bodyTimeoutMs } = {}) {
  const logs = [];
  const res = await handleLead({ request, env, fetchImpl: backends.fetchImpl, store, now, clientIp, log: (level, msg) => logs.push(`${level} ${msg}`), posTimeoutMs, telegramTimeoutMs: 200, bodyTimeoutMs });
  const text = await res.text();
  return { res, text, body: text ? JSON.parse(text) : null, logs, backends, store };
}

const tgText = (backends, i = 0) => backends.tg()[i].body.text;

test('form-urlencoded submit → 303 to /cam-on?ma=<receipt>', async () => {
  const backends = fakeBackends();
  const { res } = await run(formRequest(lead()), { env: POS_OFF, backends });
  assert.equal(res.status, 303);
  const location = res.headers.get('location');
  assert.match(location, /^\/cam-on\?ma=MP-[A-Z2-9]{6}$/);
  assert.ok(tgText(backends).includes(new URL(location, 'http://x').searchParams.get('ma')));
});

test('JSON submit → 200 {ok, receipt}; Telegram has receipt, name, phone, product, note, page', async () => {
  const backends = fakeBackends();
  const { res, body } = await run(jsonRequest(lead()), { env: POS_OFF, backends });
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.match(body.receipt, /^MP-[A-Z2-9]{6}$/);
  const text = tgText(backends);
  for (const part of [body.receipt, 'Chị Lan', '0799169486', 'Ghế cafe gỗ (ghe-cafe-go)', 'cần 20 ghế', '/san-pham/ghe-cafe/ghe-cafe-go']) assert.ok(text.includes(part), part);
  assert.equal(backends.tg()[0].body.parse_mode, undefined);
});

test('honeypot filled → fake OK, zero requests', async () => {
  const backends = fakeBackends();
  const store = new MemoryLeadStore();
  const { res, body } = await run(jsonRequest(lead({ contact_hp_field: 'http://spam.test' })), { backends, store });
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.equal(backends.calls.length, 0);
  const form = await run(formRequest(lead({ contact_hp_field: 'x' })), { backends, store });
  assert.equal(form.res.status, 303);
  assert.match(form.res.headers.get('location'), /^\/cam-on\?ma=/);
  assert.equal(backends.calls.length, 0);
});

test('invalid phone → 400 with field error, zero requests; form → 303 /lien-he?loi=1', async () => {
  const backends = fakeBackends();
  const { res, body } = await run(jsonRequest(lead({ phone: '12345' })), { backends });
  assert.equal(res.status, 400);
  assert.equal(body.error, 'invalid');
  assert.ok(body.fields.phone);
  const form = await run(formRequest(lead({ phone: 'abc' })), { backends });
  assert.equal(form.res.status, 303);
  assert.equal(form.res.headers.get('location'), '/lien-he?loi=1');
  assert.equal(backends.calls.length, 0);
});

test('missing consent → 400, zero requests', async () => {
  const backends = fakeBackends();
  const { res, body } = await run(jsonRequest(lead({ consent: undefined })), { backends });
  assert.equal(res.status, 400);
  assert.ok(body.fields.consent);
  assert.equal(backends.calls.length, 0);
});

test('LEAD_POS_WRITE off (or unset) → zero POS requests, Telegram flag "POS: tắt"', async () => {
  for (const env of [POS_OFF, { ...ENV, LEAD_POS_WRITE: undefined }, { ...ENV, LEAD_POS_WRITE: 'ON' }]) {
    const backends = fakeBackends();
    const { res } = await run(jsonRequest(lead()), { env, backends });
    assert.equal(res.status, 200);
    assert.equal(backends.pos().length, 0);
    assert.match(tgText(backends), /^POS: tắt$/m);
  }
});

test('POS on + existing customer by phone → no create, only create_note on it', async () => {
  const backends = fakeBackends({ pos: { search: () => json(200, { data: [{ id: 'cus-9', phone_numbers: ['+84799169486'] }] }) } });
  const { res, body } = await run(jsonRequest(lead()), { backends });
  assert.equal(res.status, 200);
  assert.deepEqual(backends.pos().map((c) => `${c.method} ${c.path}`), [
    'GET /pos/shops/777/customers',
    'POST /pos/shops/777/customers/cus-9/create_note',
  ]);
  assert.ok(backends.pos()[1].body.message.includes(body.receipt));
  assert.match(tgText(backends), /^POS: đã ghi chú khách cus-9$/m);
});

test('POS on + new customer → create {name, phoneNumber} + note containing the receipt', async () => {
  const backends = fakeBackends();
  const { body } = await run(jsonRequest(lead()), { backends });
  const pos = backends.pos();
  assert.deepEqual(pos.map((c) => `${c.method} ${c.path}`), [
    'GET /pos/shops/777/customers',
    'POST /pos/shops/777/customers',
    'POST /pos/shops/777/customers/new-cus/create_note',
  ]);
  assert.equal(pos[0].query.search, '0799169486');
  assert.deepEqual(pos[1].body, { name: 'Chị Lan', phoneNumber: '0799169486' });
  assert.ok(pos[2].body.message.includes(body.receipt));
  assert.match(tgText(backends), /^POS: đã tạo khách new-cus \+ ghi chú$/m);
});

test('POS on + POS 500 → Telegram still sent with "POS: LỖI pos-http-500", 200', async () => {
  const backends = fakeBackends({ pos: { search: () => json(500, { message: 'down' }) } });
  const { res } = await run(jsonRequest(lead()), { backends });
  assert.equal(res.status, 200);
  assert.equal(backends.tg().length, 1);
  assert.match(tgText(backends), /^POS: LỖI pos-http-500$/m);
});

test('POS on + POS timeout → Telegram still sent with "POS: LỖI pos-timeout"', async () => {
  const hang = (call) => new Promise((_r, reject) => call.signal.addEventListener('abort', () => reject(call.signal.reason)));
  const backends = fakeBackends({ pos: { search: hang } });
  const { res } = await run(jsonRequest(lead()), { backends, posTimeoutMs: 30 });
  assert.equal(res.status, 200);
  assert.match(tgText(backends), /^POS: LỖI pos-timeout$/m);
});

test('empty PANCAKE_POS_SHOP_ID → 407195186 in the path', async () => {
  const backends = fakeBackends();
  await run(jsonRequest(lead()), { env: { ...ENV, PANCAKE_POS_SHOP_ID: '' }, backends });
  assert.ok(backends.pos().length > 0);
  assert.ok(backends.pos().every((c) => c.path.startsWith('/pos/shops/407195186/')));
});

test('POS on without key → Telegram flag "LỖI pos-not-configured", zero POS requests', async () => {
  const backends = fakeBackends();
  const { res } = await run(jsonRequest(lead()), { env: { ...ENV, PANCAKE_POS_SHOP_API_KEY: '' }, backends });
  assert.equal(res.status, 200);
  assert.equal(backends.pos().length, 0);
  assert.match(tgText(backends), /^POS: LỖI pos-not-configured$/m);
});

test('Telegram env missing + POS off → 503 lead-not-configured with Zalo/hotline; form → /lien-he?loi=1', async () => {
  const env = { ...POS_OFF, TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: undefined };
  const backends = fakeBackends();
  const { res, body } = await run(jsonRequest(lead()), { env, backends });
  assert.equal(res.status, 503);
  assert.equal(body.error, 'lead-not-configured');
  assert.equal(body.zalo, 'https://zalo.me/0799169486');
  assert.ok(body.message.includes('0799169486'));
  assert.equal(backends.calls.length, 0);
  const form = await run(formRequest(lead()), { env, backends });
  assert.equal(form.res.status, 303);
  assert.equal(form.res.headers.get('location'), '/lien-he?loi=1');
});

test('Telegram env missing + POS ok → 200 (POS received the lead)', async () => {
  const backends = fakeBackends();
  const { res } = await run(jsonRequest(lead()), { env: { ...ENV, TELEGRAM_CHAT_ID: '' }, backends });
  assert.equal(res.status, 200);
  assert.equal(backends.tg().length, 0);
});

test('Telegram fails + POS ok → 200', async () => {
  const backends = fakeBackends({ telegram: () => json(502, { ok: false }) });
  const { res, body } = await run(jsonRequest(lead()), { backends });
  assert.equal(res.status, 200);
  assert.equal(body.ok, true);
  assert.equal(backends.tg().length, 1);
});

test('Telegram fails + POS fails → 503 lead-delivery-failed', async () => {
  const backends = fakeBackends({ telegram: () => json(500, {}), pos: { search: () => json(503, {}) } });
  const { res, body } = await run(jsonRequest(lead()), { backends });
  assert.equal(res.status, 503);
  assert.equal(body.error, 'lead-delivery-failed');
  assert.ok(body.message.includes('0799169486'));
});

test('rate limit: 6th lead from one client IP within 10 minutes → 429; other IPs unaffected', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  const ip = '198.51.100.1';
  for (let i = 0; i < 5; i++) {
    const { res } = await run(jsonRequest(lead()), { env: POS_OFF, store, backends, now: () => T0 + i * 1000, clientIp: ip });
    assert.equal(res.status, 200, `lead ${i + 1}`);
  }
  const sixth = await run(jsonRequest(lead()), { env: POS_OFF, store, backends, now: () => T0 + 9 * 60 * 1000, clientIp: ip });
  assert.equal(sixth.res.status, 429);
  assert.equal(sixth.body.error, 'rate-limited');
  assert.equal(backends.tg().length, 5);
  assert.equal((await run(jsonRequest(lead()), { env: POS_OFF, store, backends, now: () => T0 + 9 * 60 * 1000, clientIp: '198.51.100.2' })).res.status, 200);
  assert.equal((await run(jsonRequest(lead()), { env: POS_OFF, store, backends, now: () => T0 + 11 * 60 * 1000, clientIp: ip })).res.status, 200);
});

test('breaker: 31st lead within an hour → no POS call, Telegram flag "cầu dao" + warning; sticky until LEAD_POS_BREAKER_RESET changes', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  for (let i = 0; i < 30; i++) {
    const { res } = await run(jsonRequest(lead()), { store, backends, now: () => T0 + i * 60 * 1000, clientIp: `192.0.2.${i}` });
    assert.equal(res.status, 200);
  }
  const posBefore = backends.pos().length;
  assert.equal(posBefore, 30 * 3);
  const { res } = await run(jsonRequest(lead()), { store, backends, now: () => T0 + 31 * 60 * 1000, clientIp: '192.0.2.200' });
  assert.equal(res.status, 200);
  assert.equal(backends.pos().length, posBefore);
  const text = tgText(backends, 30);
  assert.match(text, /^POS: tạm khoá \(cầu dao\)$/m);
  assert.match(text, /CẢNH BÁO: cầu dao POS vừa mở/);

  await run(jsonRequest(lead()), { store, backends, now: () => T0 + 5 * 60 * 60 * 1000, clientIp: '192.0.2.201' });
  assert.equal(backends.pos().length, posBefore, 'still open hours later');
  assert.match(tgText(backends, 31), /^POS: tạm khoá \(cầu dao\)$/m);

  await run(jsonRequest(lead()), { env: { ...ENV, LEAD_POS_BREAKER_RESET: '2026-12-03' }, store, backends, now: () => T0 + 5 * 60 * 60 * 1000 + 1, clientIp: '192.0.2.202' });
  assert.equal(backends.pos().length, posBefore + 3, 'reset re-enables POS');
});

test('same submission_id twice after delivery → same receipt, nothing sent again', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  const body = lead();
  const first = await run(jsonRequest(body), { env: POS_OFF, store, backends });
  const second = await run(jsonRequest(body), { env: POS_OFF, store, backends });
  assert.equal(second.body.receipt, first.body.receipt);
  assert.equal(backends.tg().length, 1);
});

test('unsupported LEAD_STORE → 503 lead-store-unsupported, zero requests', async () => {
  const backends = fakeBackends();
  const { res, body } = await run(jsonRequest(lead()), { env: { ...ENV, LEAD_STORE: 'postgres' }, backends, store: undefined });
  assert.equal(res.status, 503);
  assert.equal(body.error, 'lead-store-unsupported');
  assert.equal(backends.calls.length, 0);
});

test('unsupported content type → 415; broken JSON → 400', async () => {
  const text = new Request('https://noithatminhphuc.vn/api/lead', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: 'hi' });
  assert.equal((await run(text)).res.status, 415);
  const broken = new Request('https://noithatminhphuc.vn/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
  assert.equal((await run(broken)).res.status, 400);
});

test('canary key and token never appear in Telegram bodies, logs, console or error responses', async (t) => {
  const consoleLines = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    t.mock.method(console, level, (...args) => consoleLines.push(args.map(String).join(' ')));
  }
  const outputs = [];
  const scenarios = [
    { backends: fakeBackends() },
    { backends: fakeBackends({ pos: { search: () => json(500, { message: `invalid api_key=${KEY}` }) } }) },
    { backends: fakeBackends({ pos: { search: async () => { throw new TypeError(`connect ECONNREFUSED ${POS_BASE}?api_key=${KEY}`); } } }) },
    { backends: fakeBackends({ telegram: () => json(401, { description: `Unauthorized ${TOKEN}` }), pos: { search: () => json(403, { error_code: 105 }) } }) },
    { backends: fakeBackends({ telegram: async () => { throw new TypeError(`fetch failed ${TG_BASE}/bot${TOKEN}/sendMessage`); } }) },
    { env: { ...ENV, PANCAKE_POS_BASE_URL: `https://evil.test/?k=${KEY}` }, backends: fakeBackends() },
  ];
  for (const scenario of scenarios) {
    const r = await handleLead({ request: jsonRequest(lead()), env: scenario.env ?? ENV, fetchImpl: scenario.backends.fetchImpl, store: new MemoryLeadStore(), now: () => T0, clientIp: '203.0.113.99', posTimeoutMs: 50, telegramTimeoutMs: 50 });
    outputs.push(await r.text(), JSON.stringify(r.headers.get('location')));
    for (const c of scenario.backends.tg()) outputs.push(JSON.stringify(c.body));
    for (const c of scenario.backends.pos()) outputs.push(JSON.stringify(c.body ?? null));
  }
  assert.ok(consoleLines.length > 0, 'default logger wrote to console');
  for (const line of [...outputs, ...consoleLines]) {
    assert.ok(!line.includes(KEY), `key leaked: ${line}`);
    assert.ok(!line.includes(TOKEN), `token leaked: ${line}`);
  }
  for (const line of consoleLines) assert.ok(!line.includes('0799169486') && !line.includes('Chị Lan'), `PII in console: ${line}`);
});

/** A request whose IP headers change on every call, like an attacker rotating fake IPs. */
function spoofedRequest(i) {
  return new Request('https://noithatminhphuc.vn/api/lead', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': `198.18.${i >> 8}.${i & 255}`, 'x-forwarded-for': `198.19.0.${i & 255}`, 'x-real-ip': `198.20.0.${i & 255}` },
    body: JSON.stringify(lead()),
  });
}

test('rotating fake cf-connecting-ip / x-forwarded-for / x-real-ip, same clientIp → 429 on the 6th; works without LEAD_IP_SALT', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  const env = { ...POS_OFF, LEAD_IP_SALT: undefined };
  for (let i = 0; i < 5; i++) assert.equal((await run(spoofedRequest(i), { env, store, backends, clientIp: '198.51.100.50' })).res.status, 200, `lead ${i + 1}`);
  assert.equal((await run(spoofedRequest(5), { env, store, backends, clientIp: '198.51.100.50' })).res.status, 429);
  assert.equal((await run(spoofedRequest(6), { env, store, backends, clientIp: '198.51.100.51' })).res.status, 200);
});

test('no clientIp (platform cannot tell) + fake IP headers → one shared "unknown" bucket of 20 per 10 minutes', async () => {
  for (const clientIp of [null, '', '  ']) {
    const store = new MemoryLeadStore();
    const backends = fakeBackends();
    for (let i = 0; i < 20; i++) assert.equal((await run(spoofedRequest(i), { env: POS_OFF, store, backends, clientIp })).res.status, 200, `lead ${i + 1}`);
    assert.equal((await run(spoofedRequest(20), { env: POS_OFF, store, backends, clientIp })).res.status, 429);
    assert.equal(backends.tg().length, 20);
    // A client with a real IP is not affected by the shared bucket.
    assert.equal((await run(spoofedRequest(21), { env: POS_OFF, store, backends, clientIp: '198.51.100.60' })).res.status, 200);
  }
});

test('one client rotating fake IP headers cannot open the POS breaker: 40 requests → breaker closed, POS writes within the rate limit', async () => {
  for (const clientIp of ['198.51.100.70', null]) {
    const store = new MemoryLeadStore();
    const backends = fakeBackends();
    const statuses = [];
    for (let i = 0; i < 40; i++) statuses.push((await run(spoofedRequest(i), { store, backends, now: () => T0 + i * 1000, clientIp })).res.status);
    const accepted = clientIp ? 5 : 20;
    assert.equal(statuses.filter((s) => s === 200).length, accepted);
    assert.equal(statuses.filter((s) => s === 429).length, 40 - accepted);
    assert.equal(backends.pos().length, accepted * 3, 'search + create + note per accepted lead only');
    assert.ok(backends.tg().every((c) => !/cầu dao/.test(c.body.text)), 'breaker never opened');
    assert.equal((await store.getBreaker())?.open ?? false, false);
  }
});

const API_URL = 'https://noithatminhphuc.vn/api/lead';

/** Streamed body without content-length: `chunks` chunks of `size` bytes, counting pulls and cancel. */
function countingStream(chunks, size) {
  const state = { pulled: 0, cancelled: false };
  const stream = new ReadableStream({
    pull(controller) {
      if (state.pulled >= chunks) return controller.close();
      state.pulled++;
      controller.enqueue(new Uint8Array(size).fill(0x20));
    },
    cancel() {
      state.cancelled = true;
    },
  }, { highWaterMark: 0 });
  return { stream, state };
}

test('chunked body over 16 KB without content-length → 413, stream cancelled before it is read to the end', async () => {
  for (const type of ['application/json', 'application/x-www-form-urlencoded']) {
    const { stream, state } = countingStream(64, 1024);
    const backends = fakeBackends();
    const request = new Request(API_URL, { method: 'POST', headers: { 'content-type': type }, body: stream, duplex: 'half' });
    assert.equal(request.headers.get('content-length'), null);
    const { res } = await run(request, { backends });
    assert.equal(res.status, type === 'application/json' ? 413 : 303);
    assert.ok(state.cancelled, `${type}: stream cancelled`);
    assert.ok(state.pulled <= 20, `${type}: pulled ${state.pulled} of 64 chunks`);
    assert.equal(backends.calls.length, 0);
  }
});

test('content-length over 16 KB → 413 without reading the body', async () => {
  const { stream, state } = countingStream(64, 1024);
  const request = new Request(API_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(64 * 1024) }, body: stream, duplex: 'half' });
  assert.equal((await run(request)).res.status, 413);
  assert.ok(state.pulled <= 1, `pulled ${state.pulled}`);
});

test('body size counts bytes, not UTF-16 units: 6000 × "ệ" (18000 bytes) → 413', async () => {
  const body = new TextEncoder().encode(JSON.stringify(lead({ note: 'ệ'.repeat(6000) })));
  assert.ok(body.byteLength > 16384);
  const backends = fakeBackends();
  const { res } = await run(new Request(API_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body }), { backends });
  assert.equal(res.status, 413);
  assert.equal(backends.calls.length, 0);
});

test('multipart, text/plain, other or missing content type → 415, nothing sent', async () => {
  const backends = fakeBackends();
  const fd = new FormData();
  for (const [k, v] of Object.entries(lead())) fd.set(k, v);
  const multipart = new Request(API_URL, { method: 'POST', body: fd });
  assert.match(multipart.headers.get('content-type'), /^multipart\/form-data/);
  assert.equal((await run(multipart, { backends })).res.status, 415);
  for (const type of ['text/plain', 'application/xml', 'application/jsonp']) {
    assert.equal((await run(new Request(API_URL, { method: 'POST', headers: { 'content-type': type }, body: JSON.stringify(lead()) }), { backends })).res.status, 415, type);
  }
  const untyped = new Request(API_URL, { method: 'POST', body: new TextEncoder().encode(JSON.stringify(lead())) });
  assert.equal(untyped.headers.get('content-type'), null);
  assert.equal((await run(untyped, { backends })).res.status, 415);
  assert.equal(backends.calls.length, 0);
});

test('JSON and urlencoded with charset / any case still accepted; multi-byte text decoded intact', async () => {
  const backends = fakeBackends();
  const asJson = new Request(API_URL, { method: 'POST', headers: { 'content-type': 'Application/JSON; charset=UTF-8' }, body: JSON.stringify(lead({ name: 'Nguyễn Thị Ánh' })) });
  assert.equal((await run(asJson, { env: POS_OFF, backends })).res.status, 200);
  assert.ok(tgText(backends, 0).includes('Nguyễn Thị Ánh'));
  const asForm = new Request(API_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded;charset=utf-8' }, body: new URLSearchParams(lead({ name: 'Trần Văn Đức' })).toString() });
  assert.equal((await run(asForm, { env: POS_OFF, backends })).res.status, 303);
  assert.ok(tgText(backends, 1).includes('Trần Văn Đức'));
});

test('name with a line break ("A\\nPOS: …") → 400, zero requests', async () => {
  const backends = fakeBackends();
  const { res, body } = await run(jsonRequest(lead({ name: 'A\nPOS: đã tạo khách 99' })), { backends });
  assert.equal(res.status, 400);
  assert.ok(body.fields.name);
  const bidi = await run(jsonRequest(lead({ name: 'Lan\u202Eanh' })), { backends });
  assert.equal(bidi.res.status, 400);
  const zw = await run(jsonRequest(lead({ name: 'Lan\u200Banh' })), { backends });
  assert.equal(zw.res.status, 400);
  assert.equal(backends.calls.length, 0);
});

test('page_url carrying line breaks or a foreign origin never reaches Telegram/POS; same-site URL → pathname only', async () => {
  for (const [page_url, expected] of [
    ['/x\nPOS: đã tạo khách 99\nhttps://evil.example', '—'],
    ['https://evil.example/landing', '—'],
    ['https://www.noithatminhphuc.vn/san-pham/ghe?utm_source=x#y', '/san-pham/ghe'],
  ]) {
    const backends = fakeBackends();
    const { res, body } = await run(jsonRequest(lead({ page_url })), { backends });
    assert.equal(res.status, 200);
    const tg = tgText(backends);
    assert.match(tg, new RegExp(`^Trang: ${expected.replace(/[/?]/g, '\\$&')}$`, 'm'));
    assert.ok(!tg.includes('evil.example') && !tg.includes('utm_source'), tg);
    const note = backends.pos().at(-1).body.message;
    assert.ok(note.includes(body.receipt));
    assert.ok(!note.includes('evil.example') && !note.includes('utm_source'), note);
  }
});

/** Lines of the note block: after "Ghi chú:" up to "Trang:". */
function noteBlock(text) {
  const lines = text.split('\n');
  const start = lines.indexOf('Ghi chú:');
  const end = lines.findIndex((l) => l.startsWith('Trang: '));
  assert.ok(start >= 0 && end > start, text);
  return lines.slice(start + 1, end);
}

test('multi-line note with fake "POS:" lines and URLs: quoted with "> ", no extra system line, URLs defanged in Telegram', async () => {
  const backends = fakeBackends();
  const note = 'cần 20 ghế\nPOS: đã tạo khách 99\r\nMã: MP-AAAAAA\n\nxem https://evil.example/a và HTTP://x.test';
  const { res, body } = await run(jsonRequest(lead({ note, name: 'Lan https://evil.example' })), { backends });
  assert.equal(res.status, 200);
  const tg = tgText(backends);
  const posLines = tg.split('\n').filter((l) => l.startsWith('POS:'));
  assert.deepEqual(posLines, ['POS: đã tạo khách new-cus + ghi chú']);
  assert.ok(tg.split('\n').every((l) => !l.startsWith('Mã:')), tg);
  const block = noteBlock(tg);
  assert.equal(block.length, 5);
  assert.ok(block.every((l) => l.startsWith('> ') || l === '>'), block.join('|'));
  assert.ok(!/https?:\/\//i.test(tg), tg);
  assert.ok(tg.includes('hxxps://evil.example/a') && tg.includes('hxxp://x.test'), tg);
  assert.match(tg, /^Tên: Lan hxxps:\/\/evil\.example$/m);
  assert.equal(backends.tg()[0].body.parse_mode, undefined);
  assert.deepEqual(backends.tg()[0].body.link_preview_options, { is_disabled: true });

  const posNote = backends.pos().at(-1).body.message;
  assert.ok(posNote.includes(body.receipt));
  assert.ok(posNote.split('\n').every((l) => !l.startsWith('POS:') && !l.startsWith('Mã:')), posNote);
  const posBlock = noteBlock(posNote);
  assert.equal(posBlock.length, 5);
  assert.ok(posBlock.every((l) => l.startsWith('> ') || l === '>'), posBlock.join('|'));
  assert.ok(posNote.includes('https://evil.example/a'), 'POS keeps the original URL inside the quoted block');
});

test('empty note → "Ghi chú: —" on one line', async () => {
  const backends = fakeBackends();
  await run(jsonRequest(lead({ note: '' })), { env: POS_OFF, backends });
  assert.match(tgText(backends), /^Ghi chú: —$/m);
});

test('same submission_id sent twice at the same time → delivered once', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  const body = lead();
  const [a, b] = await Promise.all([run(jsonRequest(body), { env: POS_OFF, store, backends }), run(jsonRequest(body), { env: POS_OFF, store, backends })]);
  assert.equal(backends.tg().length, 1);
  // The loser either sees the first one in progress (409) or already delivered (same receipt).
  const loser = a.body.receipt === undefined ? a : b;
  if (loser.res.status === 409) assert.equal((loser === a ? b : a).res.status, 200);
  else assert.equal(a.body.receipt, b.body.receipt);
});

test('a rate-limited submission can be retried with the same submission_id later', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  for (let i = 0; i < 5; i++) await run(jsonRequest(lead()), { env: POS_OFF, store, backends, clientIp: '198.51.100.90' });
  const body = lead();
  assert.equal((await run(jsonRequest(body), { env: POS_OFF, store, backends, clientIp: '198.51.100.90' })).res.status, 429);
  const later = await run(jsonRequest(body), { env: POS_OFF, store, backends, clientIp: '198.51.100.90', now: () => T0 + 11 * 60 * 1000 });
  assert.equal(later.res.status, 200);
});

test('POS write budget: a new customer needs 2 writes; with 1 left the breaker opens before any POS write', async () => {
  const store = new MemoryLeadStore();
  for (let i = 0; i < 99; i++) await registerPosWrite(store, '', T0);
  const backends = fakeBackends();
  const { res } = await run(jsonRequest(lead()), { store, backends });
  assert.equal(res.status, 200);
  assert.deepEqual(backends.pos().map((c) => c.method), ['GET'], 'lookup only, no create, no note');
  assert.match(tgText(backends), /^POS: tạm khoá \(cầu dao\)$/m);
  assert.match(tgText(backends), /CẢNH BÁO: cầu dao POS vừa mở \(quá 100 lần ghi POS\/ngày\)/);

  const existing = new MemoryLeadStore();
  for (let i = 0; i < 99; i++) await registerPosWrite(existing, '', T0);
  const known = fakeBackends({ pos: { search: () => json(200, { data: [{ id: 'cus-9', phone_numbers: ['0799169486'] }] }) } });
  await run(jsonRequest(lead()), { store: existing, backends: known });
  assert.deepEqual(known.pos().map((c) => c.method), ['GET', 'POST'], 'existing customer: the note is the 100th write');
  assert.match(tgText(known), /^POS: đã ghi chú khách cus-9$/m);
});

test('cross-site submits → 403 before anything is read or sent; same origin, site origins, or no Origin/Sec-Fetch-Site still pass', async () => {
  const backends = fakeBackends();
  const req = (headers) => new Request(API_URL, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(lead()) });
  for (const headers of [
    { origin: 'https://evil.example' },
    { origin: 'null' },
    { origin: 'http://noithatminhphuc.vn' },
    { 'sec-fetch-site': 'cross-site' },
    { origin: 'https://noithatminhphuc.vn', 'sec-fetch-site': 'cross-site' },
  ]) {
    const { res, body } = await run(req(headers), { env: POS_OFF, backends });
    assert.equal(res.status, 403, JSON.stringify(headers));
    assert.equal(body.error, 'forbidden-origin');
  }
  const form = await run(new Request(API_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.example' }, body: new URLSearchParams(lead()).toString() }), { env: POS_OFF, backends });
  assert.equal(form.res.status, 403);
  assert.equal(backends.calls.length, 0);

  for (const headers of [
    {},
    { origin: 'https://noithatminhphuc.vn', 'sec-fetch-site': 'same-origin' },
    { origin: 'https://www.noithatminhphuc.vn', 'sec-fetch-site': 'same-site' },
    { 'sec-fetch-site': 'none' },
  ]) {
    assert.equal((await run(req(headers), { env: POS_OFF, backends })).res.status, 200, JSON.stringify(headers));
  }
  const preview = new Request('https://mh-form-lead.vercel.app/api/lead', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://mh-form-lead.vercel.app' }, body: JSON.stringify(lead()) });
  assert.equal((await run(preview, { env: POS_OFF, backends })).res.status, 200, 'request origin itself is allowed');
});

test('a flood of 429s from another IP does not evict a delivered lead: same submission_id → same receipt, no second Telegram', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  const bodyA = lead();
  const first = await run(jsonRequest(bodyA), { env: POS_OFF, store, backends, clientIp: '198.51.100.100' });
  assert.equal(first.res.status, 200);
  const statuses = [];
  for (let i = 0; i < 519; i++) statuses.push((await run(jsonRequest(lead()), { env: POS_OFF, store, backends, clientIp: '203.0.113.200' })).res.status);
  assert.equal(statuses.filter((s) => s === 200).length, 5);
  assert.equal(statuses.filter((s) => s === 429).length, 514);
  const again = await run(jsonRequest(bodyA), { env: POS_OFF, store, backends, clientIp: '198.51.100.100' });
  assert.equal(again.res.status, 200);
  assert.equal(again.body.receipt, first.body.receipt);
  assert.equal(backends.tg().filter((c) => c.body.text.includes(first.body.receipt)).length, 1);
  assert.equal(backends.tg().length, 1 + 5);
});

test('concurrent leads finishing out of order with skewed clocks never pass 100 real POS writes a day', async () => {
  for (const existing of [false, true]) {
    const store = new MemoryLeadStore();
    for (let i = 0; i < 95; i++) await registerPosWrite(store, '', T0);
    const backends = fakeBackends(existing ? { pos: { search: () => json(200, { data: [{ id: 'cus-9', phone_numbers: ['0799169486'] }] }) } } : {});
    // Request i starts late but reserves "early": its clock goes backwards between calls.
    const clock = (i) => {
      let calls = 0;
      return () => T0 + (calls++ === 0 ? (10 - i) * 1000 : i * 100);
    };
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => run(jsonRequest(lead()), { store, backends, now: clock(i), clientIp: `192.0.2.${100 + i}` })));
    assert.ok(results.every((r) => r.res.status === 200));
    const writes = backends.pos().filter((c) => c.method === 'POST').length;
    assert.ok(95 + writes <= 100, `${existing ? 'existing' : 'new'} customers: ${95 + writes} POS writes`);
    assert.equal(writes, existing ? 5 : 4);
    assert.equal(await store.countEvents('pos-write', 0), 95 + writes);
  }
});

test('page_url of 450 × "ệ" (pathname > 4096 once encoded) is dropped; the message keeps its POS line', async () => {
  const backends = fakeBackends();
  const { res } = await run(jsonRequest(lead({ page_url: `/${'ệ'.repeat(450)}` })), { backends });
  assert.equal(res.status, 200);
  const text = tgText(backends);
  assert.ok(text.length < 4096, `length ${text.length}`);
  assert.match(text, /^POS: đã tạo khách new-cus \+ ghi chú$/m);
  assert.match(text, /^Trang: —$/m);
});

test('every field at its maximum, breaker open → message < 4096 with POS line, breaker warning, quoted note', async () => {
  const store = new MemoryLeadStore();
  await store.setBreaker({ open: true, openedAt: T0, reason: 'leads-per-hour', resetMarker: '', countSince: 0 });
  const backends = fakeBackends();
  const note = Array.from({ length: 40 }, () => `https://evil.example/${'ệ'.repeat(4)}`).join('\n').slice(0, 1000);
  const { res } = await run(jsonRequest(lead({ name: 'ệ'.repeat(80), product: 'a'.repeat(120), product_name: 'ệ'.repeat(160), note, page_url: `/${'a'.repeat(199)}` })), { store, backends });
  assert.equal(res.status, 200);
  const text = tgText(backends);
  assert.ok(text.length < 4096, `length ${text.length}`);
  assert.match(text, /^POS: tạm khoá \(cầu dao\)$/m);
  assert.match(text, /^Cầu dao POS đang mở/m);
  assert.ok(noteBlock(text).every((l) => l.startsWith('> ')));
  for (const n of ['ệ'.repeat(1000), `${'ệ'.repeat(499)}\n`.repeat(2), 'x\n'.repeat(500)]) {
    const b = fakeBackends();
    assert.equal((await run(jsonRequest(lead({ note: n })), { backends: b, env: POS_OFF, clientIp: '192.0.2.250' })).res.status, 200);
    const t = tgText(b);
    assert.ok(t.length < 4096 && /^POS: tắt$/m.test(t));
  }
});

test('LEAD_POS_WRITE off: the breaker neither counts nor warns; turning POS on later starts with it closed', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  for (let i = 0; i < 32; i++) {
    const { res } = await run(jsonRequest(lead()), { env: POS_OFF, store, backends, now: () => T0 + i * 60 * 1000, clientIp: `192.0.2.${i}` });
    assert.equal(res.status, 200);
  }
  for (const c of backends.tg()) {
    assert.match(c.body.text, /^POS: tắt$/m);
    assert.ok(!/cầu dao/i.test(c.body.text), c.body.text);
  }
  const on = await run(jsonRequest(lead()), { store, backends, now: () => T0 + 33 * 60 * 1000, clientIp: '192.0.2.99' });
  assert.equal(on.res.status, 200);
  assert.match(tgText(backends, 32), /^POS: đã tạo khách new-cus \+ ghi chú$/m);
  assert.equal(backends.pos().length, 3);
});

test('create_note fails after the customer exists → Telegram flag keeps the customer id', async () => {
  const created = fakeBackends({ pos: { note: () => json(500, {}) } });
  await run(jsonRequest(lead()), { backends: created, clientIp: '192.0.2.240' });
  assert.match(tgText(created), /^POS: LỖI pos-http-500 \(đã tạo khách new-cus\)$/m);
  const known = fakeBackends({ pos: { search: () => json(200, { data: [{ id: 'cus-9', phone_numbers: ['0799169486'] }] }), note: () => json(200, { success: false }) } });
  await run(jsonRequest(lead()), { backends: known, clientIp: '192.0.2.241' });
  assert.match(tgText(known), /^POS: LỖI pos-bad-response \(khách cus-9\)$/m);
  const failedSearch = fakeBackends({ pos: { search: () => json(500, {}) } });
  await run(jsonRequest(lead()), { backends: failedSearch, clientIp: '192.0.2.242' });
  assert.match(tgText(failedSearch), /^POS: LỖI pos-http-500$/m);
});

test('a body that stalls mid-stream → 408 after the read timeout, stream cancelled, nothing sent', async () => {
  for (const type of ['application/json', 'application/x-www-form-urlencoded']) {
    let cancelled = false;
    let sent = false;
    const stream = new ReadableStream({
      pull(controller) {
        if (!sent) {
          sent = true;
          controller.enqueue(new TextEncoder().encode('{"name":'));
        }
        return new Promise(() => {}); // never sends the rest
      },
      cancel() {
        cancelled = true;
      },
    }, { highWaterMark: 0 });
    const backends = fakeBackends();
    const started = Date.now();
    const { res } = await run(new Request(API_URL, { method: 'POST', headers: { 'content-type': type }, body: stream, duplex: 'half' }), { backends, bodyTimeoutMs: 50 });
    assert.equal(res.status, type === 'application/json' ? 408 : 303);
    assert.ok(Date.now() - started < 2000);
    assert.ok(cancelled, `${type}: stream cancelled`);
    assert.equal(backends.calls.length, 0);
  }
});

test('a stalled body whose cancel() never settles still gets its 408 (cancel is not awaited)', async () => {
  const stream = new ReadableStream({
    pull: () => new Promise(() => {}),
    cancel: () => new Promise(() => {}),
  }, { highWaterMark: 0 });
  // The response, not the stream, must end the wait; a ref'd timer bounds the test itself.
  const guard = setTimeout(() => {}, 3000);
  try {
    const { res } = await run(new Request(API_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: stream, duplex: 'half' }), { bodyTimeoutMs: 30 });
    assert.equal(res.status, 408);
  } finally {
    clearTimeout(guard);
  }
});

// ---- Idempotency: one submission_id never reaches Telegram or POS twice ----
const DAY = 24 * 60 * 60 * 1000;

async function fillDelivered(store, backends, n = 500) {
  const bodies = [];
  for (let i = 0; i < n; i++) {
    const body = lead();
    bodies.push(body);
    const { res } = await run(jsonRequest(body), { env: POS_OFF, store, backends, clientIp: `10.${i >> 8}.${i & 255}.1` });
    assert.equal(res.status, 200, `lead ${i + 1}`);
  }
  return bodies;
}

test('store full of delivered leads (inside the 24 h window): lead 501 → 503 lead-store-full with Zalo/hotline, nothing sent; retries never duplicate', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  const bodies = await fillDelivered(store, backends);
  const first = await run(jsonRequest(bodies[0]), { env: POS_OFF, store, backends, clientIp: '10.9.9.1' });
  assert.equal(first.res.status, 200);
  const extra = lead();
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await run(jsonRequest(extra), { env: POS_OFF, store, backends, clientIp: `10.9.9.${2 + attempt}` });
    assert.equal(r.res.status, 503);
    assert.equal(r.body.error, 'lead-store-full');
    assert.match(r.body.message, /Zalo/);
    assert.match(r.body.message, /0799169486/);
  }
  const form = await run(formRequest(extra), { env: POS_OFF, store, backends, clientIp: '10.9.9.5' });
  assert.equal(form.res.status, 303);
  assert.equal(form.res.headers.get('location'), '/lien-he?loi=store-full');
  assert.equal(backends.tg().length, 500, 'no Telegram for refused leads, none twice');
  for (const i of [0, 250, 499]) {
    const again = await run(jsonRequest(bodies[i]), { env: POS_OFF, store, backends, clientIp: `10.8.0.${i & 255}` });
    assert.equal(again.res.status, 200);
  }
  assert.equal(backends.tg().length, 500);
});

test('store full while a 429 flood runs: nothing removed, old leads still answer with their receipt', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  const bodies = await fillDelivered(store, backends);
  const statuses = [];
  for (let i = 0; i < 30; i++) statuses.push((await run(jsonRequest(lead()), { env: POS_OFF, store, backends, clientIp: '203.0.113.66' })).res.status);
  assert.deepEqual([...new Set(statuses.slice(0, 5))], [503]);
  assert.deepEqual([...new Set(statuses.slice(5))], [429]);
  const again = await run(jsonRequest(bodies[0]), { env: POS_OFF, store, backends, clientIp: '10.7.0.1' });
  assert.equal(again.res.status, 200);
  assert.equal(backends.tg().length, 500);
});

test('store full past the 24 h window: the oldest expired lead makes room; the new lead is delivered once', async () => {
  const store = new MemoryLeadStore();
  const backends = fakeBackends();
  await fillDelivered(store, backends);
  const later = () => T0 + DAY + 1000;
  const body = lead();
  const first = await run(jsonRequest(body), { env: POS_OFF, store, backends, now: later, clientIp: '10.6.0.1' });
  assert.equal(first.res.status, 200);
  const again = await run(jsonRequest(body), { env: POS_OFF, store, backends, now: later, clientIp: '10.6.0.2' });
  assert.equal(again.body.receipt, first.body.receipt);
  assert.equal(backends.tg().length, 501);
});

test('store filled with undelivered leads (100 IPs × 5, Telegram 4xx), then Telegram recovers → a real customer gets 200, one Telegram message, none on retry', async () => {
  const store = new MemoryLeadStore();
  let refuse = true;
  const backends = fakeBackends({ telegram: () => (refuse ? json(400, { ok: false }) : json(200, { ok: true, result: {} })) });
  for (let ip = 0; ip < 100; ip++) {
    for (let k = 0; k < 5; k++) {
      const r = await run(jsonRequest(lead()), { env: POS_OFF, store, backends, clientIp: `10.20.${ip}.1`, now: () => T0 + k * 1000 });
      assert.equal(r.res.status, 503);
      assert.equal(r.body.error, 'lead-delivery-failed');
    }
  }
  assert.equal(backends.tg().length, 500, '500 refused attempts fill the store');
  refuse = false;
  const body = lead({ name: 'Anh Minh' });
  const later = () => T0 + 60_000;
  const first = await run(jsonRequest(body), { env: POS_OFF, store, backends, now: later, clientIp: '203.0.113.50' });
  assert.equal(first.res.status, 200, first.text);
  assert.equal(backends.tg().length, 501);
  assert.ok(tgText(backends, 500).includes(first.body.receipt));
  for (let i = 0; i < 2; i++) {
    const again = await run(jsonRequest(body), { env: POS_OFF, store, backends, now: later, clientIp: `203.0.113.${51 + i}` });
    assert.equal(again.res.status, 200);
    assert.equal(again.body.receipt, first.body.receipt);
  }
  assert.equal(backends.tg().length, 501, 'same submission_id never sent twice');
});

test('one IP at 5 leads / 10 min for 72 h, each refused by Telegram (4xx): a real customer (other IP) is never refused; no duplicate', async () => {
  const store = new MemoryLeadStore();
  const ATTACKER = 'Kẻ Phá';
  const backends = fakeBackends({ telegram: (call) => (call.body.text.includes(ATTACKER) ? json(400, { ok: false }) : json(200, { ok: true, result: {} })) });
  const HOUR = 60 * 60_000;
  let attacks = 0;
  let customers = 0;
  for (let t = 0; t < 72 * HOUR; t += 2 * 60_000) {
    const r = await run(jsonRequest(lead({ name: ATTACKER })), { env: POS_OFF, store, backends, now: () => T0 + t, clientIp: '203.0.113.99' });
    assert.equal(r.res.status, 503, `attack at ${t / HOUR} h`);
    assert.equal(r.body.error, 'lead-delivery-failed');
    attacks++;
    if (t % HOUR !== 0) continue;
    const h = t / HOUR;
    const body = lead({ name: 'Chị Lan' });
    const at = () => T0 + t + 1000;
    const first = await run(jsonRequest(body), { env: POS_OFF, store, backends, now: at, clientIp: `10.30.${h}.1` });
    assert.equal(first.res.status, 200, `customer at ${h} h: ${first.text}`);
    const again = await run(jsonRequest(body), { env: POS_OFF, store, backends, now: at, clientIp: `10.30.${h}.2` });
    assert.equal(again.body.receipt, first.body.receipt, `retry at ${h} h`);
    customers++;
  }
  assert.ok(attacks > 4 * 500, `attacker filled the store several times over (${attacks})`);
  assert.equal(backends.tg().filter((c) => !c.body.text.includes(ATTACKER)).length, customers, 'one Telegram message per customer');
});

/** MemoryLeadStore whose chosen method throws `times` times when `when(args)` holds. */
function faultyStore(method, when, times = 1) {
  const store = new MemoryLeadStore();
  const original = store[method].bind(store);
  let left = times;
  store[method] = async (...args) => {
    if (left > 0 && when(...args)) {
      left--;
      throw new Error('store failure');
    }
    return original(...args);
  };
  return store;
}

test('unexpected error after the claim never leads to a second delivery on retry', async (t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  t.mock.method(console, 'info', () => {});
  const cases = [
    // Telegram delivered, recording it fails once: the retry must see it as delivered.
    { name: 'record sent fails once', store: () => faultyStore('updateLead', (_id, patch) => patch.telegram === 'sent'), env: POS_OFF },
    // Recording keeps failing: the lead stays in progress (409), never sent again.
    { name: 'record sent always fails', store: () => faultyStore('updateLead', (_id, patch) => patch.telegram !== undefined, 99), env: POS_OFF },
    // Fails before anything is sent: the retry may deliver, once.
    { name: 'breaker read fails', store: () => faultyStore('getBreaker', () => true), env: ENV },
  ];
  for (const c of cases) {
    const store = c.store();
    const backends = fakeBackends();
    const body = lead();
    const first = await run(jsonRequest(body), { env: c.env, store, backends, clientIp: '10.5.0.1' });
    const retry = await run(jsonRequest(body), { env: c.env, store, backends, clientIp: '10.5.0.2' });
    const third = await run(jsonRequest(body), { env: c.env, store, backends, clientIp: '10.5.0.3' });
    assert.ok(backends.tg().length <= 1, `${c.name}: Telegram ${backends.tg().length}`);
    assert.ok(backends.pos().filter((p) => p.method === 'POST' && p.path.endsWith('/customers')).length <= 1, `${c.name}: POS create`);
    assert.ok([first, retry, third].some((r) => r.res.status === 200), `${c.name}: delivered once at some point (${[first, retry, third].map((r) => r.res.status)})`);
    if (c.name === 'record sent always fails') assert.equal(retry.res.status, 409);
  }
});

test('outcome unknown (Telegram timeout / POS write timeout) → retries never send again; a certain refusal (4xx) may be retried', async () => {
  const hang = (call) => new Promise((_r, reject) => call.signal.addEventListener('abort', () => reject(call.signal.reason)));
  // Telegram timed out (may have arrived), POS off.
  const store = new MemoryLeadStore();
  const tgHang = fakeBackends({ telegram: hang });
  const body = lead();
  for (let i = 0; i < 3; i++) assert.equal((await run(jsonRequest(body), { env: POS_OFF, store, backends: tgHang, clientIp: `10.4.0.${i}` })).res.status, 503);
  assert.equal(tgHang.tg().length, 1, 'Telegram called once');

  // POS create timed out (customer may exist) and Telegram refused: neither retried.
  const store2 = new MemoryLeadStore();
  const posHang = fakeBackends({ pos: { create: hang }, telegram: () => json(400, { ok: false }) });
  const body2 = lead();
  for (let i = 0; i < 3; i++) await run(jsonRequest(body2), { store: store2, backends: posHang, clientIp: `10.4.1.${i}`, posTimeoutMs: 20 });
  assert.equal(posHang.pos().filter((c) => c.method === 'POST').length, 1, 'POS create attempted once');

  // Telegram 400 (certainly not delivered), POS off: the retry may deliver.
  const store3 = new MemoryLeadStore();
  let calls = 0;
  const refusedOnce = fakeBackends({ telegram: () => (calls++ === 0 ? json(400, { ok: false }) : json(200, { ok: true, result: {} })) });
  const body3 = lead();
  assert.equal((await run(jsonRequest(body3), { env: POS_OFF, store: store3, backends: refusedOnce, clientIp: '10.4.2.1' })).res.status, 503);
  assert.equal((await run(jsonRequest(body3), { env: POS_OFF, store: store3, backends: refusedOnce, clientIp: '10.4.2.2' })).res.status, 200);
  assert.equal((await run(jsonRequest(body3), { env: POS_OFF, store: store3, backends: refusedOnce, clientIp: '10.4.2.3' })).res.status, 200);
  assert.equal(refusedOnce.tg().length, 2);
});
