// Daily cron jobs (declared in vercel.json `crons` until the platform move; Bearer CRON_SECRET).
//   GET /api/rebuild-cron     20:00 UTC (03:00 VN): calls the Deploy Hook, nothing else.
//   GET /api/freshness-cron   00:00 UTC (07:00 VN): reads the live /build-info.json and sends one
//                             Telegram alert when the catalog is stale or unreadable; never
//                             calls the Deploy Hook (a Telegram failure cannot block a rebuild).
// Both run once a day, the most Hobby allows (a denser schedule fails the deployment).
// The work itself is runRebuildCron / runFreshnessCron: env in, { status, body } out, no Request,
// so a scheduled handler can call them directly. handleRebuildCron / handleFreshnessCron are the
// HTTP wrappers: they check the Bearer only (never the user-agent or x-vercel-cron-schedule
// headers), then run the job. Env is read from process.env at request time by the routes.
// Acceptance: reports/fable-acceptance-dot3.md D6, D7.
import { fetchBuildInfo, resolveBuildInfoUrl } from '../catalog/build-info.ts';
import { CatalogConfigError } from '../catalog/errors.ts';
import { resultResponse, textResponse, type TextResult } from '../http/respond.ts';
import { checkBearer } from '../http/secret-auth.ts';
import { TelegramAlertError, sendTelegramAlert } from '../notify/telegram-alert.ts';
import { assessFreshness, freshnessAlertText } from './freshness.ts';
import { requestRebuild, type RebuildDeps } from './pos-webhook.ts';

/** True for "M H * * *" with a valid minute and hour: runs once a day (Vercel Hobby limit). */
export function isDailySchedule(schedule: string): boolean {
  const m = /^(\d{1,2}) (\d{1,2}) \* \* \*$/.exec(schedule);
  return !!m && Number(m[1]) <= 59 && Number(m[2]) <= 23;
}

function authorize(request: Request, env: RebuildDeps['env']): Response | null {
  const auth = checkBearer(env.CRON_SECRET, request.headers.get('authorization'));
  return auth.ok ? null : textResponse(auth.status, auth.status === 503 ? 'not configured' : 'unauthorized');
}

/**
 * The nightly rebuild: calls the Deploy Hook. 200 requested, 503 hook not configured, 502 hook failed.
 * No auth check here: never wire it straight to an HTTP route (handleRebuildCron checks the Bearer).
 */
export function runRebuildCron(deps: RebuildDeps): Promise<TextResult> {
  return requestRebuild(deps, 'rebuild-cron', 200);
}

export async function handleRebuildCron(request: Request, deps: RebuildDeps): Promise<Response> {
  return authorize(request, deps.env) ?? resultResponse(await runRebuildCron(deps));
}

export interface FreshnessDeps {
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

/**
 * The daily freshness scan: reads the live build-info, alerts on Telegram when stale or unreadable.
 * No auth check here: never wire it straight to an HTTP route (handleFreshnessCron checks the Bearer).
 */
export async function runFreshnessCron({ env, fetchImpl, now = () => new Date() }: FreshnessDeps): Promise<TextResult> {
  if (!env.TELEGRAM_BOT_TOKEN?.trim() || !env.TELEGRAM_CHAT_ID?.trim()) return { status: 503, body: 'alert-not-configured' };

  let url: string;
  try {
    url = resolveBuildInfoUrl(env.BUILD_INFO_URL);
  } catch (error) {
    if (error instanceof CatalogConfigError) return { status: 503, body: error.code };
    throw error;
  }
  const freshness = assessFreshness(await fetchBuildInfo({ url, fetchImpl }), now());
  if (freshness.state === 'fresh') {
    console.log(`[freshness-cron] fresh (catalog age ${(freshness.ageMs / 3600_000).toFixed(1)} h)`);
    return { status: 200, body: 'fresh' };
  }
  try {
    await sendTelegramAlert({ token: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID, text: freshnessAlertText(freshness), apiBase: env.TELEGRAM_API_BASE_URL, fetchImpl });
  } catch (error) {
    if (!(error instanceof TelegramAlertError)) throw error;
    console.error(`[freshness-cron] ${freshness.state}; ${error.message}`);
    return { status: error.code === 'alert-failed' ? 502 : 503, body: error.code };
  }
  console.log(`[freshness-cron] ${freshness.state}${freshness.state === 'unreadable' ? ` (${freshness.reason})` : ''}: alert sent`);
  return { status: 200, body: `${freshness.state}-alerted` };
}

export async function handleFreshnessCron(request: Request, deps: FreshnessDeps): Promise<Response> {
  return authorize(request, deps.env) ?? resultResponse(await runFreshnessCron(deps));
}
