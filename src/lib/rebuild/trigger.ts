// Calls the Deploy Hook (DEPLOY_HOOK_URL, else VERCEL_DEPLOY_HOOK_URL) to rebuild production from main.
// The hook URL is a secret (whoever holds it can trigger deployments), so it is validated against
// an allowlist before any request: https on the default port to a Vercel Deploy Hook
// (api.vercel.com/v1/integrations/deploy/…) or a Cloudflare Deploy Hook (api.cloudflare.com, Workers
// Builds or Pages deploy_hooks/<id>), no user/password, no fragment; plain http only on loopback, for
// tests. The URL never appears in an error, a log line or a response:
// errors carry a code and an HTTP status only, never a URL and never a `cause`.
// Calls: POST without a body, no redirects, 5 s timeout, at most 2 calls per trigger (the second
// only after a network error, a timeout or a 5xx; a 4xx such as 429 is final).
// Acceptance: reports/fable-acceptance-dot3.md D5.
import { setTimeout as delay } from 'node:timers/promises';

export type DeployHookErrorCode = 'hook-not-configured' | 'hook-url-invalid' | 'hook-http' | 'hook-redirect' | 'hook-timeout' | 'hook-network';

export class DeployHookError extends Error {
  readonly code: DeployHookErrorCode;
  readonly status: number | null;

  constructor(code: DeployHookErrorCode, status: number | null = null) {
    super(status === null ? `deploy hook failed: ${code}` : `deploy hook failed: ${code}, status ${status}`);
    this.name = 'DeployHookError';
    this.code = code;
    this.status = status;
  }
}

const VERCEL_HOOK_PATH = '/v1/integrations/deploy/';
// Cloudflare Deploy Hooks: Workers Builds and Pages, each followed by exactly one hook id segment.
const CLOUDFLARE_HOOK_PATH = /^\/client\/v4\/(?:workers\/builds|pages\/webhooks)\/deploy_hooks\/[^/]+$/;
const LOOPBACK_HOSTS: Record<string, true> = { '127.0.0.1': true, localhost: true, '[::1]': true };
const MAX_CALLS = 2;

/** The configured hook URL: DEPLOY_HOOK_URL, or VERCEL_DEPLOY_HOOK_URL when that is empty. */
export function deployHookUrlFromEnv(env: Record<string, string | undefined>): string | undefined {
  return env.DEPLOY_HOOK_URL?.trim() ? env.DEPLOY_HOOK_URL : env.VERCEL_DEPLOY_HOOK_URL;
}

/**
 * The hook URL if allowed, else DeployHookError `hook-url-invalid` (`hook-not-configured` when empty):
 * - https://api.vercel.com/v1/integrations/deploy/… (query kept),
 * - https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>
 *   or https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/<id>,
 * - http://127.0.0.1, http://localhost or http://[::1] on any port (test stand-in).
 * Production hosts must use the default port; user, password and any fragment (even an empty `#`) are refused.
 */
export function resolveDeployHookUrl(raw: string | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) throw new DeployHookError('hook-not-configured');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    // The URL constructor's own error quotes the input: never let it surface.
    throw new DeployHookError('hook-url-invalid');
  }
  // An empty fragment ("…#") leaves url.hash empty but keeps the "#" in href.
  if (url.username || url.password || url.hash || url.href.includes('#')) throw new DeployHookError('hook-url-invalid');
  const production = url.protocol === 'https:' && url.port === '';
  const vercel = production && url.hostname === 'api.vercel.com' && url.pathname.startsWith(VERCEL_HOOK_PATH);
  const cloudflare = production && url.hostname === 'api.cloudflare.com' && CLOUDFLARE_HOOK_PATH.test(url.pathname);
  const loopback = url.protocol === 'http:' && Object.hasOwn(LOOPBACK_HOSTS, url.hostname);
  if (!vercel && !cloudflare && !loopback) throw new DeployHookError('hook-url-invalid');
  return url.href;
}

export interface TriggerOptions {
  url: string | undefined;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

/** Releases the response body; a failing cancel() (sync or async) must not turn a result into an error. */
async function discardBody(res: Response): Promise<void> {
  try {
    await res.body?.cancel();
  } catch {
    // Ignored: the status is already known, and the cancel error may quote the URL.
  }
}

async function callOnce(url: string, fetchImpl: typeof fetch, timeoutMs: number): Promise<number> {
  let res: Response;
  try {
    res = await fetchImpl(url, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    throw new DeployHookError(timedOut ? 'hook-timeout' : 'hook-network');
  }
  await discardBody(res);
  if (res.status >= 300 && res.status < 400) throw new DeployHookError('hook-redirect', res.status);
  if (res.status < 200 || res.status >= 300) throw new DeployHookError('hook-http', res.status);
  return res.status;
}

export async function triggerDeployHook({ url: raw, fetchImpl = fetch, sleep = delay, timeoutMs = 5000 }: TriggerOptions): Promise<{ status: number; attempts: number }> {
  const url = resolveDeployHookUrl(raw);
  for (let attempt = 1; ; attempt++) {
    try {
      return { status: await callOnce(url, fetchImpl, timeoutMs), attempts: attempt };
    } catch (error) {
      const e = error as DeployHookError;
      const retryable = e.code === 'hook-network' || e.code === 'hook-timeout' || (e.code === 'hook-http' && (e.status ?? 0) >= 500);
      if (!retryable || attempt >= MAX_CALLS) throw e;
      await sleep(1000);
    }
  }
}
