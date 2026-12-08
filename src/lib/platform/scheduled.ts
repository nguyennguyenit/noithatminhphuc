// Cloudflare Cron Triggers -> the cron jobs (src/lib/rebuild/cron.ts).
// wrangler.jsonc `triggers.crons` declares the schedules; Cloudflare calls the Worker's one
// `scheduled(controller, env, ctx)` (src/worker.ts) for each, and `controller.cron` says which.
// Each schedule runs its job directly with the Worker env: no Request and no Bearer (the
// CRON_SECRET check belongs to the HTTP routes /api/*-cron only).
// Logs: the cron, the job, the status and the job's fixed-code body. Never an env value.
// A failed run must show as failed in Cloudflare (Past Cron Events, logs): handleScheduled
// rejects on an unknown cron or an error status, and a job that throws rejects as is.
import { runFreshnessCron, runRebuildCron } from '../rebuild/cron.ts';
import type { TextResult } from '../http/respond.ts';

type CronEnv = Record<string, string | undefined>;
type CronJob = (deps: { env: CronEnv; fetchImpl?: typeof fetch }) => Promise<TextResult>;

/** Schedule (UTC) -> job. Must equal wrangler.jsonc `triggers.crons`. */
export const CRON_JOBS: Readonly<Record<string, { job: string; run: CronJob }>> = {
  '0 20 * * *': { job: 'rebuild-cron', run: runRebuildCron },
  '0 0 * * *': { job: 'freshness-cron', run: runFreshnessCron },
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
  // The jobs map every expected failure to a status and a fixed code; an unexpected throw
  // rejects, so the run shows as failed in the Worker's cron log.
  const { status, body } = await entry.run({ env: stringEnv(workerEnv), fetchImpl });
  const line = `[scheduled] ${cron} ${entry.job}: ${status} ${body}`;
  if (status >= 200 && status < 300) console.log(line);
  else console.error(line);
  return { cron, job: entry.job, status, body };
}

/** A cron run that did not succeed; the message holds the cron, job, status and fixed code only. */
export class ScheduledJobError extends Error {
  name = 'ScheduledJobError';
}

/**
 * The Worker's `scheduled` handler: runs the job, hands the promise to ctx.waitUntil and returns
 * it, and rejects with ScheduledJobError on an unknown cron or a status >= 400.
 */
export function handleScheduled(
  controller: { cron: string },
  env: Record<string, unknown>,
  ctx: { waitUntil(promise: Promise<unknown>): void },
  fetchImpl?: typeof fetch,
): Promise<void> {
  const run = runScheduled(controller.cron, env, fetchImpl).then((result) => {
    if (result.job === null) throw new ScheduledJobError(`unknown cron ${JSON.stringify(result.cron)}`);
    if (result.status >= 400) throw new ScheduledJobError(`${result.cron} ${result.job}: ${result.status} ${result.body}`);
  });
  ctx.waitUntil(run);
  return run;
}
