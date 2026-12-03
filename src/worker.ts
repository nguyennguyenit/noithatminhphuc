// Cloudflare Worker entry (astro.config.mjs `workerEntryPoint`, built to dist/_worker.js).
// fetch: the adapter's own handler (static assets are served before the Worker runs; the Worker
// renders /lien-he and /api/*). scheduled: wrangler.jsonc Cron Triggers, see
// src/lib/platform/scheduled.ts.
import type { SSRManifest } from 'astro';
import { App } from 'astro/app';
import { handle } from '@astrojs/cloudflare/handler';
import { handleScheduled } from './lib/platform/scheduled.ts';

type FetchArgs = Parameters<typeof handle>;
type WorkerEnv = FetchArgs[3];
type WorkerContext = FetchArgs[4];

export function createExports(manifest: SSRManifest) {
  const app = new App(manifest);
  return {
    default: {
      fetch: (request: FetchArgs[2], env: WorkerEnv, ctx: WorkerContext) => handle(manifest, app, request, env, ctx),
      // Returns the run (also passed to ctx.waitUntil), so a failed cron is recorded as failed.
      scheduled: (controller: { cron: string }, env: WorkerEnv, ctx: WorkerContext) => handleScheduled(controller, env, ctx),
    },
  };
}
