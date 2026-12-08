// Freshness of the live catalog, read from the live /build-info.json by the daily freshness cron.
// The nightly rebuild runs at 20:00 UTC and the scan at 00:00 UTC, so a healthy catalog is 3-5 h
// old at scan time, while a failed nightly build (guard FAIL keeps the old deployment live) or a
// missed cron leaves it 27-29 h old: 26 h separates the two even with Hobby's up-to-59-minute
// cron drift. A file that cannot be read, or a timestamp more than 5 minutes in the future,
// is "unreadable" and alerts too: unknown freshness must not stay silent.
// Acceptance: reports/fable-acceptance-dot3.md D7.
import type { BuildInfo, BuildInfoRead } from '../catalog/build-info.ts';

export const MAX_CATALOG_AGE_MS = 26 * 3600 * 1000;
export const FUTURE_SKEW_MS = 5 * 60 * 1000;

export type Freshness =
  | { state: 'fresh'; ageMs: number }
  | { state: 'stale'; ageMs: number; info: BuildInfo }
  | { state: 'unreadable'; reason: string };

export function assessFreshness(read: BuildInfoRead, now: Date): Freshness {
  if (!read.ok) return { state: 'unreadable', reason: read.reason };
  const ageMs = now.getTime() - Date.parse(read.info.catalogFetchedAt);
  if (ageMs < -FUTURE_SKEW_MS) return { state: 'unreadable', reason: 'future-timestamp' };
  return ageMs > MAX_CATALOG_AGE_MS ? { state: 'stale', ageMs, info: read.info } : { state: 'fresh', ageMs };
}

export function freshnessAlertText(f: Exclude<Freshness, { state: 'fresh' }>): string {
  if (f.state === 'unreadable') {
    return `noithatminhphuc.com: không đọc được /build-info.json trên live (${f.reason}). Không biết catalog còn tươi không: kiểm trang live và log Vercel.`;
  }
  const hours = (f.ageMs / 3600_000).toFixed(1);
  return [
    'noithatminhphuc.com: build catalog không lên live — kiểm log Vercel (chốt chặn có thể đã FAIL, bản cũ vẫn live).',
    `catalogFetchedAt: ${f.info.catalogFetchedAt} (cũ ${hours} giờ, ngưỡng 26 giờ)`,
    `catalogSource: ${f.info.catalogSource}, builtAt: ${f.info.builtAt}`,
  ].join('\n');
}
