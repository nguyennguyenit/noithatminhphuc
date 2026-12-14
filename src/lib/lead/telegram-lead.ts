// Sends a lead to the shop's Telegram chat (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID) with Bot API
// sendMessage: plain text (no parse_mode, so customer input cannot inject markup), one attempt,
// timeout 5 s, success only on HTTP 200 with `ok: true`.
// The bot token travels in the request path, so requests go only to https://api.telegram.org or
// an http loopback mock set through TELEGRAM_API_BASE (tests/harness), and errors are short codes
// (`tg-not-configured`, `tg-config`, `tg-timeout`, `tg-network`, `tg-http-<status>`,
// `tg-bad-response`), never a URL, body or `cause`.
// TODO: once PR #7 is merged, replace this adapter with src/lib/notify (that one reads
// TELEGRAM_API_BASE_URL; this one reads TELEGRAM_API_BASE as plans phase 09 names it; agree on
// one name when rebasing, see docs/lead-form.md).
import { fitText } from './message.ts';
import { isAbortError, withTimeout } from './timeout.ts';

export const TELEGRAM_DEFAULT_API_BASE = 'https://api.telegram.org';
export const TELEGRAM_MAX_TEXT = 4096;
export const TELEGRAM_TIMEOUT_MS = 5000;

export type TelegramErrorCode = 'tg-not-configured' | 'tg-config' | 'tg-timeout' | 'tg-network' | 'tg-bad-response' | `tg-http-${number}`;

export class TelegramLeadError extends Error {
  readonly code: TelegramErrorCode;

  constructor(code: TelegramErrorCode) {
    super(`telegram: ${code}`);
    this.name = 'TelegramLeadError';
    this.code = code;
  }
}

const LOOPBACK_HOSTS: Record<string, true> = { '127.0.0.1': true, localhost: true, '[::1]': true };

/** Only the default or an http loopback origin; anything else → null (never echoed). */
export function resolveTelegramApiBase(raw: string | undefined): string | null {
  const value = (raw ?? '').trim();
  if (!value || value.replace(/\/+$/, '') === TELEGRAM_DEFAULT_API_BASE) return TELEGRAM_DEFAULT_API_BASE;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' || !Object.hasOwn(LOOPBACK_HOSTS, url.hostname) || url.username || url.password || url.search || url.hash) return null;
  return url.href.replace(/\/+$/, '');
}

export function isTelegramConfigured(env: Record<string, string | undefined>): boolean {
  return Boolean(env.TELEGRAM_BOT_TOKEN?.trim() && env.TELEGRAM_CHAT_ID?.trim());
}

export interface SendTelegramOptions {
  env: Record<string, string | undefined>;
  text: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/** Throws TelegramLeadError; resolves when Telegram accepted the message. */
export async function sendTelegramLead({ env, text, fetchImpl = fetch, timeoutMs = TELEGRAM_TIMEOUT_MS }: SendTelegramOptions): Promise<void> {
  const token = env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) throw new TelegramLeadError('tg-not-configured');
  const base = resolveTelegramApiBase(env.TELEGRAM_API_BASE);
  if (!base) throw new TelegramLeadError('tg-config');
  await withTimeout(timeoutMs, async (signal) => {
    let res: Response;
    try {
      res = await fetchImpl(`${base}/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          // Safety net only: handler texts are composed within TELEGRAM_TEXT_BUDGET (message.ts).
          text: fitText(text, TELEGRAM_MAX_TEXT),
          link_preview_options: { is_disabled: true },
        }),
        redirect: 'manual',
        signal,
      });
    } catch (error) {
      throw new TelegramLeadError(isAbortError(error) ? 'tg-timeout' : 'tg-network');
    }
    if (res.status !== 200) {
      void res.body?.cancel().catch(() => {});
      throw new TelegramLeadError(`tg-http-${res.status}`);
    }
    let reply: unknown;
    try {
      reply = await res.json();
    } catch (error) {
      throw new TelegramLeadError(isAbortError(error) ? 'tg-timeout' : 'tg-bad-response');
    }
    if ((reply as { ok?: unknown } | null)?.ok !== true) throw new TelegramLeadError('tg-bad-response');
  });
}
