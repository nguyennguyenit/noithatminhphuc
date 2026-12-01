// Vercel cron handlers (vercel.json `crons`, Bearer CRON_SECRET sent by Vercel).
//   GET /api/rebuild-cron     20:00 UTC (03:00 VN): calls the Deploy Hook, nothing else.
//   GET /api/freshness-cron   00:00 UTC (07:00 VN): reads the live /build-info.json and sends one
//                             Telegram alert when the catalog is stale or unreadable; never
//                             calls the Deploy Hook (a Telegram failure cannot block a rebuild).
// Both run once a day, the most Hobby allows (a denser schedule fails the deployment). Auth is
// the Bearer only, never the user-agent or x-vercel-cron-schedule headers. Env is read from
// process.env at request time. Acceptance: reports/fable-acceptance-dot3.md D6, D7.
import { fetchBuildInfo, resolveBuildInfoUrl } from '../catalog/build-info.ts';
import { CatalogConfigError } from '../catalog/errors.ts';
import { textResponse } from '../http/respond.ts';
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

export async function handleRebuildCron(request: Request, deps: RebuildDeps): Promise<Response> {
  return authorize(request, deps.env) ?? requestRebuild(deps, 'rebuild-cron', 200);
}

export interface FreshnessDeps {
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

export async function handleFreshnessCron(request: Request, { env, fetchImpl, now = () => new Date() }: FreshnessDeps): Promise<Response> {
  const denied = authorize(request, env);
  if (denied) return denied;
  if (!env.TELEGRAM_BOT_TOKEN?.trim() || !env.TELEGRAM_CHAT_ID?.trim()) return textResponse(503, 'alert-not-configured');

  let url: string;
  try {
    url = resolveBuildInfoUrl(env.BUILD_INFO_URL);
  } catch (error) {
    if (error instanceof CatalogConfigError) return textResponse(503, error.code);
    throw error;
  }
  const freshness = assessFreshness(await fetchBuildInfo({ url, fetchImpl }), now());
  if (freshness.state === 'fresh') {
    console.log(`[freshness-cron] fresh (catalog age ${(freshness.ageMs / 3600_000).toFixed(1)} h)`);
    return textResponse(200, 'fresh');
  }
  try {
    await sendTelegramAlert({ token: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID, text: freshnessAlertText(freshness), apiBase: env.TELEGRAM_API_BASE_URL, fetchImpl });
  } catch (error) {
    if (!(error instanceof TelegramAlertError)) throw error;
    console.error(`[freshness-cron] ${freshness.state}; ${error.message}`);
    return textResponse(error.code === 'alert-failed' ? 502 : 503, error.code);
  }
  console.log(`[freshness-cron] ${freshness.state}${freshness.state === 'unreadable' ? ` (${freshness.reason})` : ''}: alert sent`);
  return textResponse(200, `${freshness.state}-alerted`);
}
