// Nightly rebuild (vercel.json crons). Logic and contract: src/lib/rebuild/cron.ts.
import type { APIRoute } from 'astro';
import { handleRebuildCron } from '../../lib/rebuild/cron.ts';

export const prerender = false;

export const GET: APIRoute = ({ request }) => handleRebuildCron(request, { env: process.env });
