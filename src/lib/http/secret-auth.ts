// Shared-secret check for endpoints called by machines (POS webhook header, Vercel cron Bearer).
// A configured secret that is missing, shorter than 32 characters or padded with whitespace is
// "not configured" (503): a weak secret never opens the endpoint, even to a caller who knows it.
// Values are compared as sha256 digests with timingSafeEqual, so neither the length nor the
// content leaks through timing. Nothing here logs a presented or configured value.
// Acceptance: reports/fable-acceptance-dot3.md D3.
import { createHash, timingSafeEqual } from 'node:crypto';

export const MIN_SECRET_LENGTH = 32;

export type SecretCheck = { ok: true } | { ok: false; status: 401 | 503 };

const digest = (value: string) => new Uint8Array(createHash('sha256').update(value, 'utf8').digest());

function usable(configured: string | undefined): configured is string {
  return typeof configured === 'string' && configured.length >= MIN_SECRET_LENGTH && configured === configured.trim();
}

export function checkSecret(configured: string | undefined, presented: string | null | undefined): SecretCheck {
  if (!usable(configured)) return { ok: false, status: 503 };
  if (!presented) return { ok: false, status: 401 };
  return timingSafeEqual(digest(configured), digest(presented)) ? { ok: true } : { ok: false, status: 401 };
}

/** `Authorization: Bearer <secret>`, exactly (Vercel cron sends CRON_SECRET this way). */
export function checkBearer(configured: string | undefined, authorization: string | null | undefined): SecretCheck {
  if (!usable(configured)) return { ok: false, status: 503 };
  const prefix = 'Bearer ';
  if (!authorization || !authorization.startsWith(prefix)) return { ok: false, status: 401 };
  return checkSecret(configured, authorization.slice(prefix.length));
}
