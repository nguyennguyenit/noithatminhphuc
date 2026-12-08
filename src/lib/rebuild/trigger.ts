// Calls the Deploy Hook (DEPLOY_HOOK_URL, else VERCEL_DEPLOY_HOOK_URL) to rebuild production from main.
// The hook URL is a secret (whoever holds it can trigger deployments), so it is parsed into a
// DeployHook before any request, and only a DeployHook can be called: the URL fetched is rebuilt
// from its parts, so a hook that fails to parse has no value to call. Accepted: https on the default
// port to a Vercel Deploy Hook (api.vercel.com/v1/integrations/deploy/<project>/<id>) or a
// Cloudflare Deploy Hook (api.cloudflare.com, Workers Builds or Pages deploy_hooks/<id>), no
// user/password, no fragment, every id segment a HookId; plain http only on loopback, for tests.
// The URL never appears in an error, a log line or a response:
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

declare const hookIdBrand: unique symbol;
declare const deployHookBrand: unique symbol;

/**
 * One path segment of a hook id, kept percent-encoded as it is sent. Only hookId() makes one:
 * non-empty, and once decoded non-empty, neither "." nor "..", with no "/" and no "\".
 */
export type HookId = string & { readonly [hookIdBrand]: true };

/** A parsed hook. Only parseDeployHook() makes one, and triggerDeployHook() takes nothing else. */
export type DeployHook = DeployHookParts & { readonly [deployHookBrand]: true };

type DeployHookParts =
  | { readonly kind: 'vercel'; readonly project: HookId; readonly id: HookId; readonly query: string }
  | { readonly kind: 'cloudflare'; readonly product: CloudflareProduct; readonly id: HookId; readonly query: string }
  | { readonly kind: 'loopback'; readonly url: string };

type CloudflareProduct = 'workers' | 'pages';

const VERCEL_ORIGIN = 'https://api.vercel.com';
const VERCEL_PREFIX = '/v1/integrations/deploy/';
const CLOUDFLARE_ORIGIN = 'https://api.cloudflare.com';
// Cloudflare Deploy Hooks: Workers Builds and Pages, each followed by exactly one hook id segment.
const CLOUDFLARE_PREFIX: Record<CloudflareProduct, string> = {
  workers: '/client/v4/workers/builds/deploy_hooks/',
  pages: '/client/v4/pages/webhooks/deploy_hooks/',
};
const LOOPBACK_HOSTS: Record<string, true> = { '127.0.0.1': true, localhost: true, '[::1]': true };
const MAX_CALLS = 2;

/** The configured hook URL: DEPLOY_HOOK_URL, or VERCEL_DEPLOY_HOOK_URL when that is empty. */
export function deployHookUrlFromEnv(env: Record<string, string | undefined>): string | undefined {
  return env.DEPLOY_HOOK_URL?.trim() ? env.DEPLOY_HOOK_URL : env.VERCEL_DEPLOY_HOOK_URL;
}

const invalid = () => new DeployHookError('hook-url-invalid');

/** The segment as a HookId, else hook-url-invalid. "%2f" or "..%2f" in a segment is refused here. */
function hookId(segment: string): HookId {
  let decoded: string;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    throw invalid(); // a malformed escape such as "%zz": the URIError quotes the input
  }
  if (!decoded || decoded === '.' || decoded === '..' || decoded.includes('/') || decoded.includes('\\')) throw invalid();
  return segment as HookId;
}

/** The `count` segments after `prefix` in `pathname`, as HookIds; any other count is invalid. */
function idsAfter(pathname: string, prefix: string, count: number): HookId[] | null {
  if (!pathname.startsWith(prefix)) return null;
  const segments = pathname.slice(prefix.length).split('/');
  if (segments.length !== count) throw invalid();
  return segments.map(hookId);
}

const brand = (hook: DeployHookParts): DeployHook => Object.freeze(hook) as DeployHook;

/**
 * The hook if allowed, else DeployHookError `hook-url-invalid` (`hook-not-configured` when empty):
 * - https://api.vercel.com/v1/integrations/deploy/<project>/<id> (query kept),
 * - https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/<id>
 *   or https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/<id> (query kept),
 * - http://127.0.0.1, http://localhost or http://[::1] on any port, any path (test stand-in).
 * Production hosts must use the default port; user, password and any fragment (even an empty `#`) are refused.
 */
export function parseDeployHook(raw: string | undefined): DeployHook {
  const value = (raw ?? '').trim();
  if (!value) throw new DeployHookError('hook-not-configured');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    // The URL constructor's own error quotes the input: never let it surface.
    throw invalid();
  }
  // An empty fragment ("…#") leaves url.hash empty but keeps the "#" in href.
  if (url.username || url.password || url.hash || url.href.includes('#')) throw invalid();
  if (url.protocol === 'http:' && Object.hasOwn(LOOPBACK_HOSTS, url.hostname)) return brand({ kind: 'loopback', url: url.href });
  if (url.protocol !== 'https:' || url.port !== '') throw invalid();
  if (url.origin === VERCEL_ORIGIN) {
    const ids = idsAfter(url.pathname, VERCEL_PREFIX, 2);
    if (ids) return brand({ kind: 'vercel', project: ids[0], id: ids[1], query: url.search });
  }
  if (url.origin === CLOUDFLARE_ORIGIN) {
    for (const product of Object.keys(CLOUDFLARE_PREFIX) as CloudflareProduct[]) {
      const ids = idsAfter(url.pathname, CLOUDFLARE_PREFIX[product], 1);
      if (ids) return brand({ kind: 'cloudflare', product, id: ids[0], query: url.search });
    }
  }
  throw invalid();
}

/** The URL a hook is called at, rebuilt from its parsed parts. */
export function deployHookUrl(hook: DeployHook): string {
  switch (hook.kind) {
    case 'vercel':
      return `${VERCEL_ORIGIN}${VERCEL_PREFIX}${hook.project}/${hook.id}${hook.query}`;
    case 'cloudflare':
      return `${CLOUDFLARE_ORIGIN}${CLOUDFLARE_PREFIX[hook.product]}${hook.id}${hook.query}`;
    case 'loopback':
      return hook.url;
  }
}

export interface TriggerOptions {
  hook: DeployHook;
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

/** Calls a parsed hook; a raw URL must go through parseDeployHook() first. */
export async function triggerDeployHook({ hook, fetchImpl = fetch, sleep = delay, timeoutMs = 5000 }: TriggerOptions): Promise<{ status: number; attempts: number }> {
  const url = deployHookUrl(hook);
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
