// Calling the Deploy Hook: which env variable, allowed URLs, retries, timeout, and the hook URL (a secret:
// anyone holding it can trigger deployments) never leaking through errors or logs.
// Acceptance: reports/fable-acceptance-dot3.md D5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { DeployHookError, deployHookUrlFromEnv, resolveDeployHookUrl, triggerDeployHook } from '../src/lib/rebuild/trigger.ts';
import { startLoopback, captureConsole } from './helpers/loopback-server.mjs';

const CANARY_PATH = '/v1/integrations/deploy/prj_HOOKCANARY/HOOK-CANARY-TOKEN';
const noSleep = async () => {};

/** Every surface an error can leak through. */
function assertNoCanary(err, canaries = ['HOOKCANARY', 'HOOK-CANARY']) {
  const surfaces = [err.message, err.stack, String(err), inspect(err, { depth: null }), JSON.stringify(err), ...Object.getOwnPropertyNames(err).map((k) => String(err[k]))];
  for (const s of surfaces) for (const c of canaries) assert.ok(!String(s).includes(c), `canary ${c} leaked: ${s}`);
  assert.equal(err.cause, undefined);
}

test('allowed hook URLs: Vercel or Cloudflare Deploy Hook on the default port, or an http loopback stand-in', () => {
  for (const ok of [
    'https://api.vercel.com/v1/integrations/deploy/prj_x/y',
    'https://api.vercel.com/v1/integrations/deploy/prj_x/y?buildCache=false',
    'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/abc123',
    'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/abc123?source=pos',
    'https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/abc-def',
    'https://api.cloudflare.com:443/client/v4/pages/webhooks/deploy_hooks/abc-def',
    'http://127.0.0.1:9/x',
    'http://localhost:9/x',
    'http://[::1]:9/x',
  ]) assert.equal(typeof resolveDeployHookUrl(ok), 'string', ok);

  for (const bad of [
    // Vercel lookalikes and other hosts.
    'https://evil.test/x',
    'https://127.0.0.1:9/x',
    'https://localhost:9/x',
    'https://api.vercel.com.evil.test/v1/integrations/deploy/a/b',
    'https://api.vercel.com/v2/other',
    'https://api.vercel.com/v1/integrations/deployx/a',
    'https://api.vercel.com:8443/v1/integrations/deploy/a/b',
    'http://api.vercel.com/v1/integrations/deploy/a/b',
    'https://u:p@api.vercel.com/v1/integrations/deploy/a/b',
    'https://HOOK-CANARY@api.vercel.com/v1/integrations/deploy/a/b',
    'https://:HOOK-CANARY@api.vercel.com/v1/integrations/deploy/a/b',
    'https://api.vercel.com/v1/integrations/deploy/a/b#HOOK-CANARY',
    'https://api.vercel.com/v1/integrations/deploy/a/HOOK-CANARY#',
    'https://hooks.example.test/deploy/a/b',
    // Cloudflare lookalikes, other ports, other API paths.
    'https://api.cloudflare.com.evil.test/client/v4/workers/builds/deploy_hooks/abc',
    'https://cloudflare.com/client/v4/workers/builds/deploy_hooks/abc',
    'https://api.cloudflare.com:8443/client/v4/workers/builds/deploy_hooks/abc',
    'http://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/abc',
    'https://u:p@api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/abc',
    'https://api.cloudflare.com/client/v4/accounts/acc/pages/projects/p/deployments',
    'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/',
    'https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks',
    'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/abc/extra',
    'https://api.cloudflare.com/client/v4/workers/builds/triggers/abc',
    'https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/abc#HOOK-CANARY',
    // Loopback: http on the three names only, no credentials or fragment.
    'http://evil.test/HOOK-CANARY',
    'http://0.0.0.0:9/x',
    'http://127.0.0.2:9/x',
    'http://u:p@127.0.0.1:9/x',
    'http://127.0.0.1:9/x#frag',
    'http://127.0.0.1:9/HOOK-CANARY#',
    'ftp://api.vercel.com/v1/integrations/deploy/a/b',
    'not a url HOOK-CANARY',
  ]) {
    assert.throws(() => resolveDeployHookUrl(bad), (e) => {
      assert.ok(e instanceof DeployHookError);
      assert.equal(e.code, 'hook-url-invalid', bad);
      assertNoCanary(e);
      return true;
    });
  }
  for (const empty of [undefined, '', '   ']) {
    assert.throws(() => resolveDeployHookUrl(empty), (e) => e instanceof DeployHookError && e.code === 'hook-not-configured');
  }
});

test('an invalid URL makes no request at all', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return new Response(''); };
  for (const bad of ['https://evil.test/x', 'https://127.0.0.1:9/x', 'https://api.vercel.com:8443/v1/integrations/deploy/a/b', 'http://0.0.0.0:9/x', 'not a url HOOK-CANARY', 'https://api.cloudflare.com/client/v4/accounts/HOOK-CANARY']) {
    await assert.rejects(triggerDeployHook({ url: bad, fetchImpl, sleep: noSleep }), (e) => { assert.equal(e.code, 'hook-url-invalid', bad); assertNoCanary(e); return true; });
  }
  await assert.rejects(triggerDeployHook({ url: undefined, fetchImpl, sleep: noSleep }), (e) => e.code === 'hook-not-configured');
  assert.equal(calls, 0);
});

test('hook URL from env: DEPLOY_HOOK_URL first, VERCEL_DEPLOY_HOOK_URL as fallback, neither → hook-not-configured', async () => {
  const primary = 'https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/PRIMARY';
  const fallback = 'https://api.vercel.com/v1/integrations/deploy/prj_x/FALLBACK';
  assert.equal(deployHookUrlFromEnv({ DEPLOY_HOOK_URL: primary, VERCEL_DEPLOY_HOOK_URL: fallback }), primary);
  assert.equal(deployHookUrlFromEnv({ VERCEL_DEPLOY_HOOK_URL: fallback }), fallback);
  assert.equal(deployHookUrlFromEnv({ DEPLOY_HOOK_URL: '  ', VERCEL_DEPLOY_HOOK_URL: fallback }), fallback, 'a blank DEPLOY_HOOK_URL is empty');

  const seen = [];
  const fetchImpl = async (u) => { seen.push(u); return new Response(null, { status: 201 }); };
  await triggerDeployHook({ url: deployHookUrlFromEnv({ DEPLOY_HOOK_URL: primary, VERCEL_DEPLOY_HOOK_URL: fallback }), fetchImpl, sleep: noSleep });
  await triggerDeployHook({ url: deployHookUrlFromEnv({ VERCEL_DEPLOY_HOOK_URL: fallback }), fetchImpl, sleep: noSleep });
  assert.deepEqual(seen, [primary, fallback]);

  for (const env of [{}, { DEPLOY_HOOK_URL: '', VERCEL_DEPLOY_HOOK_URL: '' }, { DEPLOY_HOOK_URL: ' ', VERCEL_DEPLOY_HOOK_URL: undefined }]) {
    await assert.rejects(triggerDeployHook({ url: deployHookUrlFromEnv(env), fetchImpl, sleep: noSleep }), (e) => e instanceof DeployHookError && e.code === 'hook-not-configured', JSON.stringify(env));
  }
  assert.equal(seen.length, 2);
});

test('success: one POST without a body reaches the hook path (positive control for the leak checks)', async () => {
  const hook = await startLoopback(() => ({ status: 201, body: { job: { id: 'j', state: 'PENDING' } } }));
  try {
    const { result, lines } = await captureConsole(() => triggerDeployHook({ url: hook.origin + CANARY_PATH, sleep: noSleep }));
    assert.deepEqual(result, { status: 201, attempts: 1 });
    assert.equal(hook.requests.length, 1);
    assert.equal(hook.requests[0].method, 'POST');
    assert.equal(hook.requests[0].path, CANARY_PATH);
    assert.equal(hook.requests[0].body, '');
    for (const l of lines) assert.ok(!l.includes('HOOK'), l);
  } finally {
    await hook.close();
  }
});

test('5xx is retried once (2 calls max) and then fails as hook-http without the URL', async () => {
  const hook = await startLoopback(() => ({ status: 500, body: 'boom' }));
  try {
    const { result: err, lines } = await captureConsole(() => triggerDeployHook({ url: hook.origin + CANARY_PATH, sleep: noSleep }).then(() => null, (e) => e));
    assert.ok(err instanceof DeployHookError);
    assert.equal(err.code, 'hook-http');
    assert.equal(err.status, 500);
    assert.equal(hook.requests.length, 2);
    assertNoCanary(err);
    for (const l of lines) assert.ok(!l.includes('HOOK'), l);
  } finally {
    await hook.close();
  }
});

test('4xx (429 rate limit, 404) is not retried', async () => {
  for (const status of [429, 404]) {
    const hook = await startLoopback(() => ({ status, body: { error: 'x' } }));
    try {
      const err = await triggerDeployHook({ url: hook.origin + CANARY_PATH, sleep: noSleep }).then(() => null, (e) => e);
      assert.equal(err.code, 'hook-http');
      assert.equal(err.status, status);
      assert.equal(hook.requests.length, 1);
      assertNoCanary(err);
    } finally {
      await hook.close();
    }
  }
});

test('a redirect is an error and is not followed', async () => {
  const target = await startLoopback(() => ({ status: 200 }));
  const hook = await startLoopback(() => ({ status: 307, headers: { location: `${target.origin}/elsewhere` } }));
  try {
    const err = await triggerDeployHook({ url: hook.origin + CANARY_PATH, sleep: noSleep }).then(() => null, (e) => e);
    assert.equal(err.code, 'hook-redirect');
    assert.equal(target.requests.length, 0);
    assert.equal(hook.requests.length, 1);
    assertNoCanary(err);
  } finally {
    await hook.close();
    await target.close();
  }
});

test('a hanging hook times out (retried once) within the injected timeout', async () => {
  const hook = await startLoopback(() => 'hang');
  try {
    const started = Date.now();
    const err = await triggerDeployHook({ url: hook.origin + CANARY_PATH, sleep: noSleep, timeoutMs: 150 }).then(() => null, (e) => e);
    assert.equal(err.code, 'hook-timeout');
    assert.ok(Date.now() - started < 2000);
    assert.ok(hook.requests.length >= 1 && hook.requests.length <= 2);
    assertNoCanary(err);
  } finally {
    await hook.close();
  }
});

test('a network error carrying the URL (as undici does) does not leak it', async () => {
  let calls = 0;
  const url = `https://api.vercel.com${CANARY_PATH}`;
  const fetchImpl = async (u) => {
    calls++;
    throw new TypeError(`fetch failed ${u}`, { cause: new Error(String(u)) });
  };
  const { result: err, lines } = await captureConsole(() => triggerDeployHook({ url, fetchImpl, sleep: noSleep }).then(() => null, (e) => e));
  assert.equal(err.code, 'hook-network');
  assert.equal(calls, 2);
  assertNoCanary(err);
  for (const l of lines) assert.ok(!l.includes('HOOK'), l);
});

test('a retry that succeeds reports two attempts', async () => {
  const hook = await startLoopback((_req, _r, i) => (i === 0 ? { status: 503 } : { status: 200, body: {} }));
  try {
    assert.deepEqual(await triggerDeployHook({ url: hook.origin + CANARY_PATH, sleep: noSleep }), { status: 200, attempts: 2 });
  } finally {
    await hook.close();
  }
});

/** A real 200/5xx Response whose body.cancel() rejects with an error quoting the hook URL. */
function responseWithFailingCancel(status, url) {
  const res = new Response('payload', { status });
  Object.defineProperty(res, 'body', { value: { cancel: () => Promise.reject(new TypeError(`cancel failed ${url}`, { cause: new Error(url) })) } });
  return res;
}

test('a body.cancel() that rejects does not turn a 200 into an error', async () => {
  const url = `https://api.vercel.com${CANARY_PATH}`;
  let calls = 0;
  const fetchImpl = async (u) => { calls++; return responseWithFailingCancel(200, u); };
  const { result, lines } = await captureConsole(() => triggerDeployHook({ url, fetchImpl, sleep: noSleep }));
  assert.deepEqual(result, { status: 200, attempts: 1 });
  assert.equal(calls, 1);
  for (const l of lines) assert.ok(!l.includes('HOOK'), l);
});

test('a body.cancel() that rejects on a 5xx still fails as hook-http without the URL', async () => {
  const url = `https://api.vercel.com${CANARY_PATH}`;
  let calls = 0;
  const fetchImpl = async (u) => { calls++; return responseWithFailingCancel(502, u); };
  const { result: err, lines } = await captureConsole(() => triggerDeployHook({ url, fetchImpl, sleep: noSleep }).then(() => null, (e) => e));
  assert.ok(err instanceof DeployHookError);
  assert.equal(err.code, 'hook-http');
  assert.equal(err.status, 502);
  assert.equal(calls, 2);
  assertNoCanary(err);
  for (const l of lines) assert.ok(!l.includes('HOOK'), l);
});
