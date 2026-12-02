// Calls the Deploy Hook (DEPLOY_HOOK_URL, else VERCEL_DEPLOY_HOOK_URL) to rebuild production from main.
// The hook URL is a secret (whoever holds it can trigger deployments), so it is validated before any
// request (https without credentials or fragment; plain http only on loopback, for tests) and never
// appears in an error, a log line or a response:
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

const LOOPBACK_HOSTS: Record<string, true> = { '127.0.0.1': true, localhost: true, '[::1]': true };
const MAX_CALLS = 2;

/** The configured hook URL: DEPLOY_HOOK_URL, or VERCEL_DEPLOY_HOOK_URL when that is empty. */
export function deployHookUrlFromEnv(env: Record<string, string | undefined>): string | undefined {
  return env.DEPLOY_HOOK_URL?.trim() ? env.DEPLOY_HOOK_URL : env.VERCEL_DEPLOY_HOOK_URL;
}

/** The hook URL if allowed: https without user, password or fragment, or an http loopback stand-in. */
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
  if (url.username || url.password || url.hash) throw new DeployHookError('hook-url-invalid');
  const secure = url.protocol === 'https:';
  const loopback = url.protocol === 'http:' && Object.hasOwn(LOOPBACK_HOSTS, url.hostname);
  if (!secure && !loopback) throw new DeployHookError('hook-url-invalid');
  return url.href;
}

export interface TriggerOptions {
  url: string | undefined;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

async function callOnce(url: string, fetchImpl: typeof fetch, timeoutMs: number): Promise<number> {
  let res: Response;
  try {
    res = await fetchImpl(url, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    throw new DeployHookError(timedOut ? 'hook-timeout' : 'hook-network');
  }
  await res.body?.cancel();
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
