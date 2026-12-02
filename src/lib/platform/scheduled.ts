// Cloudflare Cron Triggers -> the existing cron handlers (src/lib/rebuild/cron.ts).
// wrangler.jsonc `triggers.crons` declares the schedules; Cloudflare calls the Worker's one
// `scheduled(controller, env, ctx)` (src/worker.ts) for each, and `controller.cron` says which.
// Each cron is mapped to its handler through an internal Request that carries
// `Authorization: Bearer <CRON_SECRET>`, so the handlers keep the contract they had as Vercel
// cron routes. A missing CRON_SECRET sends no header: the handler answers 503 "not configured".
// TODO: the handlers become plain functions taking env (no Request). Then drop the Request and
// the Bearer here, and CRON_SECRET from the Worker.
// Logs: the cron, the job, the status and the handler's fixed-code body. Never an env value.
import { handleFreshnessCron, handleRebuildCron } from '../rebuild/cron.ts';

type CronEnv = Record<string, string | undefined>;
type CronHandler = (request: Request, deps: { env: CronEnv; fetchImpl?: typeof fetch }) => Promise<Response>;

/** Schedule (UTC) -> job. Must equal wrangler.jsonc `triggers.crons`. */
export const CRON_JOBS: Readonly<Record<string, { job: string; path: string; handler: CronHandler }>> = {
  '0 20 * * *': { job: 'rebuild-cron', path: '/api/rebuild-cron', handler: handleRebuildCron },
  '0 0 * * *': { job: 'freshness-cron', path: '/api/freshness-cron', handler: handleFreshnessCron },
};

export type ScheduledResult =
  | { cron: string; job: string; status: number; body: string }
  | { cron: string; job: null; status: null; body: 'unknown-cron' };

/** String values of the Worker env (bindings such as ASSETS are objects and dropped). */
export function stringEnv(env: Record<string, unknown>): CronEnv {
  const out: CronEnv = {};
  for (const [k, v] of Object.entries(env)) if (typeof v === 'string') out[k] = v;
  return out;
}

export async function runScheduled(cron: string, workerEnv: Record<string, unknown>, fetchImpl?: typeof fetch): Promise<ScheduledResult> {
  const entry = Object.hasOwn(CRON_JOBS, cron) ? CRON_JOBS[cron] : undefined;
  if (!entry) {
    console.error(`[scheduled] unknown cron ${JSON.stringify(cron)}: no job`);
    return { cron, job: null, status: null, body: 'unknown-cron' };
  }
  const env = stringEnv(workerEnv);
  const headers = new Headers();
  if (env.CRON_SECRET) headers.set('authorization', `Bearer ${env.CRON_SECRET}`);
  const request = new Request(`https://scheduled.internal${entry.path}`, { headers });
  // The handlers map every expected failure to a status and a fixed code; an unexpected throw
  // rejects, so the run shows as failed in the Worker's cron log.
  const response = await entry.handler(request, { env, fetchImpl });
  const body = await response.text();
  const line = `[scheduled] ${cron} ${entry.job}: ${response.status} ${body}`;
  if (response.ok) console.log(line);
  else console.error(line);
  return { cron, job: entry.job, status: response.status, body };
}
