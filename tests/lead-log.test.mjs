// Run: pnpm test. Logs carry only the receipt (MP-…) and short codes: never the POS customer id,
// phone (any spelling), name, note, key or token, on any branch of POST /api/lead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleLead } from '../src/lib/lead/handler.ts';
import { MemoryLeadStore, MAX_LEADS_KEPT } from '../src/lib/lead/store.ts';

const KEY = 'KEY-CANARY-LOG';
const TOKEN = 'TG-CANARY-LOG';
const CUSTOMER = 'CUS-CANARY-12345';
const NAME = 'Khách Canary Tên';
const NOTE = 'NOTE-CANARY ghi chú riêng';
const PHONE = '0912 345 678';
const FORBIDDEN = [KEY, TOKEN, CUSTOMER, NAME, 'NOTE-CANARY', '0912345678', '912345678', '+84912345678', '84912345678', PHONE];
const POS_BASE = 'http://127.0.0.1:4999/pos';
const TG_BASE = 'http://127.0.0.1:4998/tg';
const T0 = Date.UTC(2026, 11, 3, 3, 0, 0);
const URL_ = 'https://noithatminhphuc.vn/api/lead';
const ENV = { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '-1001', TELEGRAM_API_BASE: TG_BASE, PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_SHOP_ID: '777', PANCAKE_POS_BASE_URL: POS_BASE, LEAD_POS_WRITE: 'on', LEAD_IP_SALT: 'salt' };

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const lead = (extra = {}) => JSON.stringify({ name: NAME, phone: PHONE, note: NOTE, consent: 'on', submission_id: crypto.randomUUID(), ...extra });
const req = (body = lead(), headers = {}) => new Request(URL_, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });

function backends({ search, create, note, telegram } = {}) {
  return async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    if (url.href.startsWith(TG_BASE)) return (telegram ?? (() => json(200, { ok: true, result: {} })))();
    if (method === 'GET') return (search ?? (() => json(200, { data: [] })))();
    if (url.pathname.endsWith('/create_note')) return (note ?? (() => json(200, { success: true })))();
    return (create ?? (() => json(200, { success: true, data: { id: CUSTOMER } })))();
  };
}
const existing = () => json(200, { data: [{ id: CUSTOMER, phone_numbers: ['+84912345678'] }] });
const fail = (s) => () => json(s, { message: `boom ${KEY} ${CUSTOMER}` });

test('no customer id, phone, name, note, key or token in any log line, on every branch', async (t) => {
  const lines = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) t.mock.method(console, level, (...args) => lines.push(args.map(String).join(' ')));
  const statuses = {};
  const go = async (name, request, { env = ENV, fetchImpl = backends(), store = new MemoryLeadStore(), clientIp = '203.0.113.1', bodyTimeoutMs } = {}) => {
    const res = await handleLead({ request, env, fetchImpl, store, now: () => T0, clientIp, posTimeoutMs: 50, telegramTimeoutMs: 50, bodyTimeoutMs });
    statuses[name] = res.status;
    await res.text();
  };

  await go('success-new-customer', req());
  await go('success-existing-customer', req(), { fetchImpl: backends({ search: existing }) });
  await go('pos-search-500', req(), { fetchImpl: backends({ search: fail(500) }) });
  await go('pos-create-500', req(), { fetchImpl: backends({ create: fail(500) }) });
  await go('pos-note-500-created', req(), { fetchImpl: backends({ note: fail(500) }) });
  await go('pos-note-500-existing', req(), { fetchImpl: backends({ search: existing, note: fail(500) }) });
  await go('telegram-500', req(), { fetchImpl: backends({ telegram: fail(500) }) });
  await go('both-fail-503', req(), { fetchImpl: backends({ search: existing, note: fail(500), telegram: fail(500) }) });
  await go('not-configured-503', req(), { env: { ...ENV, TELEGRAM_BOT_TOKEN: '', LEAD_POS_WRITE: 'off' } });

  const limited = new MemoryLeadStore();
  for (let i = 0; i < 6; i++) await go(`rate-${i}`, req(), { store: limited, env: { ...ENV, LEAD_POS_WRITE: 'off' } });
  await go('too-large-413', req(lead({ note: 'x'.repeat(20000) })));
  await go('type-415', new Request(URL_, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: lead() }));
  const stalled = new ReadableStream({ pull: () => new Promise(() => {}) }, { highWaterMark: 0 });
  await go('stalled-408', new Request(URL_, { method: 'POST', headers: { 'content-type': 'application/json' }, body: stalled, duplex: 'half' }), { bodyTimeoutMs: 20 });
  await go('origin-403', req(lead(), { origin: 'https://evil.example' }));
  await go('honeypot', req(lead({ contact_hp_field: 'x' })));
  await go('invalid-400', req(lead({ phone: '12' })));

  const tripped = new MemoryLeadStore();
  await tripped.setBreaker({ open: true, openedAt: T0, reason: 'leads-per-hour', resetMarker: '', countSince: 0 });
  await go('breaker-open', req(), { store: tripped });

  const full = new MemoryLeadStore();
  for (let i = 0; i < MAX_LEADS_KEPT; i++) await full.claimSubmission({ receipt: `MP-F${i}`, submissionId: `f-${i}`, createdAt: T0, telegram: 'pending', pos: 'pending', posError: null, telegramError: null, posCustomerId: null }, T0);
  await go('store-full', req(), { store: full });

  assert.equal(statuses['rate-5'], 429);
  assert.deepEqual(
    [statuses['too-large-413'], statuses['type-415'], statuses['stalled-408'], statuses['origin-403'], statuses['store-full'], statuses['both-fail-503']],
    [413, 415, 408, 403, 503, 503],
  );
  assert.ok(lines.length >= 10, `logged ${lines.length} lines`);
  assert.ok(lines.some((l) => /MP-[A-Z2-9]{6}/.test(l)), 'receipts are logged');
  for (const line of lines) for (const secret of FORBIDDEN) assert.ok(!line.includes(secret), `"${secret}" in log: ${line}`);
});
