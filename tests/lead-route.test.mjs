// Run: pnpm test. The POST /api/lead route adapter (src/pages/api/lead.ts) with a fake Astro context.
// Env comes from `locals.runtime.env` without Telegram/POS settings, so nothing leaves the process:
// accepted leads answer 503 lead-not-configured, rejected ones 429.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL, POST } from '../src/pages/api/lead.ts';

const lead = () => ({ name: 'Chị Lan', phone: '0799169486', consent: 'on', submission_id: crypto.randomUUID() });

function context(i, clientAddress) {
  const request = new Request('https://noithatminhphuc.vn/api/lead', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': `198.18.0.${i}`, 'x-forwarded-for': `198.19.0.${i}`, 'x-real-ip': `198.20.0.${i}` },
    body: JSON.stringify(lead()),
  });
  const ctx = { request, locals: { runtime: { env: { LEAD_IP_SALT: 'route-test' } } } };
  Object.defineProperty(ctx, 'clientAddress', {
    get() {
      if (clientAddress === undefined) throw new Error('clientAddress is not available in this adapter');
      return clientAddress;
    },
  });
  return ctx;
}

test('route rate-limits on context.clientAddress; rotating fake IP headers do not reset it', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await POST(context(i, '192.0.2.10'))).status, 503, `lead ${i + 1}`);
  assert.equal((await POST(context(5, '192.0.2.10'))).status, 429);
  assert.equal((await POST(context(6, '192.0.2.11'))).status, 503);
});

test('route without clientAddress → shared "unknown" bucket, fake IP headers ignored', async () => {
  const statuses = [];
  for (let i = 0; i < 25; i++) statuses.push((await POST(context(i, undefined))).status);
  assert.deepEqual([...new Set(statuses.slice(0, 20))], [503]);
  assert.deepEqual([...new Set(statuses.slice(20))], [429]);
});

test('any other method → 405 with Allow: POST', async () => {
  const res = await ALL({ request: new Request('https://noithatminhphuc.vn/api/lead', { method: 'GET' }) });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'POST');
  assert.equal((await res.json()).error, 'method-not-allowed');
});

test('without a runtime env (Node/Vercel) the route reads process.env on every request', async (t) => {
  const saved = process.env.LEAD_STORE;
  t.after(() => {
    if (saved === undefined) delete process.env.LEAD_STORE;
    else process.env.LEAD_STORE = saved;
  });
  process.env.LEAD_STORE = 'postgres';
  const ctx = context(200, '192.0.2.200');
  delete ctx.locals.runtime;
  const res = await POST(ctx);
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'lead-store-unsupported');
});
