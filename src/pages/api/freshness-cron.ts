// Daily freshness scan of the live catalog (vercel.json crons). Logic and contract: src/lib/rebuild/cron.ts.
import type { APIRoute } from 'astro';
import { handleFreshnessCron } from '../../lib/rebuild/cron.ts';

export const prerender = false;

export const GET: APIRoute = ({ request }) => handleFreshnessCron(request, { env: process.env });
