// POST /api/pos-webhook: Pancake POS calls it when a record changes (webhook type `products`).
// 1. Secret header `x-pos-webhook-secret` = POS_WEBHOOK_SECRET (POS signs nothing; it sends the
//    headers configured on the shop). Checked before the body is read: missing/short secret 503,
//    wrong value 401.
// 2. Only a `products` body requests a rebuild. POS sends no type field for `products` or
//    `variations_warehouses` (docs: both are `{ data: { record, success } }`), so the shape
//    decides: `data.record.variations` is an array (schema Product). Anything else answers 204 and
//    logs one line with key names only (no values), to fix the recognizer from a real delivery.
// 3. Always call the Deploy Hook, no debounce: Vercel cancels duplicate builds itself, and
//    skipping a call could swallow the second of two quick price changes (60 calls/hour cap).
//    Hook failure answers 502 so POS redelivers (after 10 and 40 minutes); the nightly cron is
//    the last net. The body is never logged or forwarded.
// Env is read at request time from process.env (never Vite's build-time env: secrets stay out of the
// bundle). Acceptance: reports/fable-acceptance-dot3.md D4.
import { textResponse } from '../http/respond.ts';
import { checkSecret } from '../http/secret-auth.ts';
import { DeployHookError, deployHookUrlFromEnv, triggerDeployHook } from './trigger.ts';

export const POS_WEBHOOK_HEADER = 'x-pos-webhook-secret';

export interface RebuildDeps {
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Key names of the body and of data.record (at most 30), for the "ignored" log line. */
function shapeOf(body: unknown): string {
  if (!isObject(body)) return Array.isArray(body) ? '(array)' : typeof body === 'undefined' ? '(not json)' : `(${typeof body})`;
  const top = Object.keys(body).slice(0, 30).join(',');
  const record = isObject(body.data) && isObject(body.data.record) ? Object.keys(body.data.record).slice(0, 30).join(',') : '-';
  return `keys=[${top}] data.record=[${record}]`;
}

/** Requests a rebuild and maps the outcome to a response (shared with the rebuild cron). */
export async function requestRebuild(deps: RebuildDeps, label: string, okStatus: number): Promise<Response> {
  try {
    const { status, attempts } = await triggerDeployHook({ url: deployHookUrlFromEnv(deps.env), fetchImpl: deps.fetchImpl, sleep: deps.sleep, timeoutMs: deps.timeoutMs });
    console.log(`[${label}] deploy hook accepted (status ${status}, attempts ${attempts})`);
    return textResponse(okStatus, 'rebuild requested');
  } catch (error) {
    if (!(error instanceof DeployHookError)) throw error;
    console.error(`[${label}] ${error.message}`);
    const notConfigured = error.code === 'hook-not-configured' || error.code === 'hook-url-invalid';
    return textResponse(notConfigured ? 503 : 502, notConfigured ? 'deploy hook not configured' : 'deploy hook failed');
  }
}

export async function handlePosWebhook(request: Request, deps: RebuildDeps): Promise<Response> {
  const auth = checkSecret(deps.env.POS_WEBHOOK_SECRET, request.headers.get(POS_WEBHOOK_HEADER));
  if (!auth.ok) return textResponse(auth.status, auth.status === 503 ? 'not configured' : 'unauthorized');

  let body: unknown;
  try {
    body = JSON.parse(await request.text());
  } catch {
    body = undefined;
  }
  const isProducts = isObject(body) && isObject(body.data) && isObject(body.data.record) && Array.isArray(body.data.record.variations);
  if (!isProducts) {
    console.log(`[pos-webhook] ignored: not a products payload ${shapeOf(body)}`);
    return textResponse(204);
  }
  return requestRebuild(deps, 'pos-webhook', 202);
}
