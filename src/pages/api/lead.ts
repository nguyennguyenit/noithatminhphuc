// POST /api/lead: lead form endpoint (server function; the rest of the site stays as configured).
// Env is read from process.env on every request, never through import.meta.env: Vite inlines
// import.meta.env.<NAME> into the bundle at build time, which would bake the POS key and the bot
// token into the function code and ignore later env changes. Locally, export the variables in
// the shell that runs `astro dev`/`astro preview` (a .env file is not loaded into process.env).
// Missing env never throws at import or build time; the handler answers 503 at request time.
import type { APIRoute } from 'astro';
import { handleLead, type LeadEnv } from '../../lib/lead/handler.ts';

export const prerender = false;

const LEAD_ENV_KEYS = [
  'PANCAKE_POS_SHOP_API_KEY',
  'PANCAKE_POS_SHOP_ID',
  'PANCAKE_POS_BASE_URL',
  'LEAD_POS_WRITE',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHAT_ID',
  'TELEGRAM_API_BASE',
  'LEAD_IP_SALT',
  'LEAD_STORE',
  'LEAD_POS_BREAKER_RESET',
] as const;

function readLeadEnv(): LeadEnv {
  const source = globalThis.process?.env ?? {};
  const env: LeadEnv = {};
  for (const key of LEAD_ENV_KEYS) env[key] = source[key];
  return env;
}

export const POST: APIRoute = (context) => {
  let address: string | null = null;
  try {
    address = context.clientAddress;
  } catch {
    // clientAddress throws when the adapter cannot tell; proxy headers are used first anyway
  }
  return handleLead({ request: context.request, env: readLeadEnv(), clientAddress: address });
};

export const ALL: APIRoute = () =>
  new Response(JSON.stringify({ ok: false, error: 'method-not-allowed' }), {
    status: 405,
    headers: { allow: 'POST', 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
