// POST /api/lead: thin adapter between the hosting platform and the platform-neutral handler
// (src/lib/lead/handler.ts). Everything platform-specific lives here, nothing else reads env:
//   - env: Cloudflare Workers runtime env (`locals.runtime.env`, Astro Cloudflare adapter) when
//     present; otherwise `process.env`, guarded with `typeof process` so Workers without nodejs
//     compat never touch it. Read on every request, never via import.meta.env (Vite would inline
//     import.meta.env.<NAME> into the bundle at build time, baking the POS key and bot token into
//     the code). Locally (`astro dev`), export the variables in the shell: a .env file is not
//     loaded into process.env.
//   - client IP: only Astro `context.clientAddress`, which the platform adapter takes from its
//     trusted source. IP request headers are never read here (a client can set them). No address
//     → null, and the handler puts the request in one shared, tighter rate-limit bucket.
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

type RuntimeLocals = { runtime?: { env?: Record<string, unknown> } };

function readLeadEnv(locals: unknown): LeadEnv {
  const runtimeEnv = (locals as RuntimeLocals | undefined)?.runtime?.env;
  const source: Record<string, unknown> = runtimeEnv ?? (typeof process !== 'undefined' && process.env ? process.env : {});
  const env: LeadEnv = {};
  for (const key of LEAD_ENV_KEYS) {
    const value = source[key];
    env[key] = typeof value === 'string' ? value : undefined;
  }
  return env;
}

export const POST: APIRoute = (context) => {
  let clientIp: string | null = null;
  try {
    clientIp = context.clientAddress || null;
  } catch {
    // the adapter cannot tell: shared "unknown" bucket
  }
  return handleLead({ request: context.request, env: readLeadEnv(context.locals), clientIp });
};

export const ALL: APIRoute = () =>
  new Response(JSON.stringify({ ok: false, error: 'method-not-allowed' }), {
    status: 405,
    headers: { allow: 'POST', 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
