// Operational alert to Telegram: one sendMessage, success only on {ok:true}, and the bot token
// (it travels in the URL path) never leaking. Acceptance: reports/fable-acceptance-dot3.md D8.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { TELEGRAM_API_BASE, TelegramAlertError, resolveTelegramApiBase, sendTelegramAlert } from '../src/lib/notify/telegram-alert.ts';
import { startLoopback, captureConsole } from './helpers/loopback-server.mjs';

const TOKEN = 'TG-CANARY';
const CHAT = 'CHAT-CANARY';

function assertNoToken(err) {
  const surfaces = [err.message, err.stack, String(err), inspect(err, { depth: null }), JSON.stringify(err), ...Object.getOwnPropertyNames(err).map((k) => String(err[k]))];
  for (const s of surfaces) assert.ok(!String(s).includes(TOKEN), `token leaked: ${s}`);
  assert.equal(err.cause, undefined);
}

test('API base: api.telegram.org by default, otherwise only an http loopback stand-in', () => {
  assert.equal(TELEGRAM_API_BASE, 'https://api.telegram.org');
  assert.equal(resolveTelegramApiBase(undefined), TELEGRAM_API_BASE);
  assert.equal(resolveTelegramApiBase(''), TELEGRAM_API_BASE);
  assert.equal(resolveTelegramApiBase('http://127.0.0.1:5/'), 'http://127.0.0.1:5');
  for (const bad of ['https://api.telegram.org.evil.test', 'https://evil.test', 'http://api.telegram.org', 'https://127.0.0.1:5', 'nope']) {
    assert.throws(() => resolveTelegramApiBase(bad), (e) => e instanceof TelegramAlertError && e.code === 'alert-config', bad);
  }
});

test('a foreign API base or a missing token/chat makes no request', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return Response.json({ ok: true }); };
  await assert.rejects(sendTelegramAlert({ token: TOKEN, chatId: CHAT, text: 'x', apiBase: 'https://evil.test', fetchImpl }), (e) => e.code === 'alert-config' && (assertNoToken(e), true));
  await assert.rejects(sendTelegramAlert({ token: '', chatId: CHAT, text: 'x', fetchImpl }), (e) => e.code === 'alert-not-configured');
  await assert.rejects(sendTelegramAlert({ token: TOKEN, chatId: undefined, text: 'x', fetchImpl }), (e) => e.code === 'alert-not-configured');
  assert.equal(calls, 0);
});

test('success: POST /bot<token>/sendMessage with chat_id and text, no parse_mode (positive control)', async () => {
  const tg = await startLoopback(() => ({ status: 200, body: { ok: true, result: { message_id: 1 } } }));
  try {
    const long = 'x'.repeat(5000);
    await sendTelegramAlert({ token: TOKEN, chatId: CHAT, text: long, apiBase: tg.origin });
    assert.equal(tg.requests.length, 1);
    const r = tg.requests[0];
    assert.equal(r.method, 'POST');
    assert.equal(r.path, `/bot${TOKEN}/sendMessage`);
    assert.match(r.headers['content-type'], /application\/json/);
    const body = JSON.parse(r.body);
    assert.equal(body.chat_id, CHAT);
    assert.ok(body.text.length <= 4096);
    assert.equal(body.parse_mode, undefined);
  } finally {
    await tg.close();
  }
});

test('failures (HTTP 500, 401, 200 with ok:false, timeout, network) are alert-failed, sent once, no token anywhere', async () => {
  const cases = [
    () => ({ status: 500, body: { ok: false, description: `bad ${TOKEN}` } }),
    () => ({ status: 401, body: { ok: false } }),
    () => ({ status: 200, body: { ok: false } }),
    () => ({ status: 200, body: 'not json' }),
    () => 'hang',
  ];
  for (const respond of cases) {
    const tg = await startLoopback(respond);
    try {
      const { result: err, lines } = await captureConsole(() => sendTelegramAlert({ token: TOKEN, chatId: CHAT, text: 'x', apiBase: tg.origin, timeoutMs: 150 }).then(() => null, (e) => e));
      assert.ok(err instanceof TelegramAlertError);
      assert.equal(err.code, 'alert-failed');
      assert.equal(tg.requests.length, 1, 'no retry');
      assertNoToken(err);
      for (const l of lines) assert.ok(!l.includes(TOKEN), l);
    } finally {
      await tg.close();
    }
  }
  const fetchImpl = async (u) => { throw new TypeError(`fetch failed ${u}`, { cause: new Error(String(u)) }); };
  const err = await sendTelegramAlert({ token: TOKEN, chatId: CHAT, text: 'x', fetchImpl }).then(() => null, (e) => e);
  assert.equal(err.code, 'alert-failed');
  assertNoToken(err);
});
