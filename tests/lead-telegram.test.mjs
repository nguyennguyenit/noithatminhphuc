// Run: pnpm test. Requests go to a fake fetch; no real Telegram message is sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendTelegramLead, resolveTelegramApiBase, isTelegramConfigured, TelegramLeadError, TELEGRAM_MAX_TEXT } from '../src/lib/lead/telegram-lead.ts';

const TOKEN = 'TG-CANARY-TOKEN';
const env = { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '-100123', TELEGRAM_API_BASE: 'http://127.0.0.1:9' };
const json = (status, body) => new Response(JSON.stringify(body), { status });

test('API base: default, or http loopback only', () => {
  assert.equal(resolveTelegramApiBase(undefined), 'https://api.telegram.org');
  assert.equal(resolveTelegramApiBase(' https://api.telegram.org/ '), 'https://api.telegram.org');
  assert.equal(resolveTelegramApiBase('http://localhost:4378/tg/'), 'http://localhost:4378/tg');
  for (const bad of ['https://evil.test', 'http://api.telegram.org', 'https://127.0.0.1', 'http://127.0.0.1/?x=1', 'nope']) {
    assert.equal(resolveTelegramApiBase(bad), null, bad);
  }
});

test('sends plain text sendMessage to the chat, no parse_mode', async () => {
  const calls = [];
  await sendTelegramLead({ env, text: 'Lead <b>x</b>', fetchImpl: async (url, init) => { calls.push({ url: String(url), init }); return json(200, { ok: true }); } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:9/bot${TOKEN}/sendMessage`);
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.chat_id, '-100123');
  assert.equal(body.text, 'Lead <b>x</b>');
  assert.equal('parse_mode' in body, false);
  assert.ok(calls[0].init.signal instanceof AbortSignal);
});

test('long text is cut to Telegram\'s 4096-character limit', async () => {
  let sent;
  await sendTelegramLead({ env, text: 'x'.repeat(5000), fetchImpl: async (_u, init) => { sent = JSON.parse(init.body).text; return json(200, { ok: true }); } });
  assert.equal(sent.length, TELEGRAM_MAX_TEXT);
});

async function codeOf(promise) {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof TelegramLeadError);
    assert.ok(!error.message.includes(TOKEN) && !String(error.stack).includes(TOKEN), 'token leaked');
    assert.equal(error.cause, undefined);
    return error.code;
  }
  assert.fail('expected a TelegramLeadError');
}

test('failures are short codes and never carry the token', async () => {
  const send = (fetchImpl, extra = {}) => sendTelegramLead({ env: { ...env, ...extra }, text: 't', fetchImpl, timeoutMs: 30 });
  let called = false;
  assert.equal(await codeOf(send(async () => { called = true; }, { TELEGRAM_BOT_TOKEN: '' })), 'tg-not-configured');
  assert.equal(await codeOf(send(async () => { called = true; }, { TELEGRAM_CHAT_ID: ' ' })), 'tg-not-configured');
  assert.equal(await codeOf(send(async () => { called = true; }, { TELEGRAM_API_BASE: 'https://evil.test' })), 'tg-config');
  assert.equal(called, false);
  assert.equal(await codeOf(send(async () => json(401, { description: `bad ${TOKEN}` }))), 'tg-http-401');
  assert.equal(await codeOf(send(async () => json(200, { ok: false }))), 'tg-bad-response');
  assert.equal(await codeOf(send(async () => { throw new TypeError(`fetch failed /bot${TOKEN}/`); })), 'tg-network');
  assert.equal(await codeOf(send((_u, init) => new Promise((_r, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason))))), 'tg-timeout');
});

test('configured only with both token and chat id', () => {
  assert.equal(isTelegramConfigured(env), true);
  assert.equal(isTelegramConfigured({ TELEGRAM_BOT_TOKEN: TOKEN }), false);
  assert.equal(isTelegramConfigured({ TELEGRAM_CHAT_ID: '1' }), false);
});

test('reply body that stalls past the timeout → tg-timeout (not tg-bad-response)', async () => {
  const fetchImpl = async (_url, init) => {
    const body = new ReadableStream({
      pull: () => new Promise((_r, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason))),
    }, { highWaterMark: 0 });
    return new Response(body, { status: 200 });
  };
  await assert.rejects(sendTelegramLead({ env, text: 'x', fetchImpl, timeoutMs: 30 }), (e) => e instanceof TelegramLeadError && e.code === 'tg-timeout');
});

test('safety-net cut keeps whole emoji: never half a surrogate pair', async () => {
  let sent = '';
  const text = `${'a'.repeat(TELEGRAM_MAX_TEXT - 2)}😀😀😀`;
  await sendTelegramLead({ env, text, fetchImpl: async (_u, init) => { sent = JSON.parse(init.body).text; return json(200, { ok: true }); } });
  assert.ok(sent.length <= TELEGRAM_MAX_TEXT);
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(sent), 'no lone high surrogate');
  assert.ok(sent.endsWith('…'));
});
