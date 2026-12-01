// Operational alert to a Telegram chat (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID). The bot token
// travels in the request path, so a request goes only to api.telegram.org (or an http loopback
// stand-in set by tests through TELEGRAM_API_BASE_URL), and errors carry a code and a status,
// never a URL, a response body or a `cause`. One attempt, 5 s timeout; success only on HTTP 200
// with `ok: true`. Plain text (no parse_mode), at most 4096 characters (Telegram's limit).
// Acceptance: reports/fable-acceptance-dot3.md D8. Reused by the lead outbox later (phase 08).

export const TELEGRAM_API_BASE = 'https://api.telegram.org';
export const TELEGRAM_MAX_TEXT = 4096;

export type TelegramAlertCode = 'alert-not-configured' | 'alert-config' | 'alert-failed';

export class TelegramAlertError extends Error {
  readonly code: TelegramAlertCode;
  readonly status: number | null;

  constructor(code: TelegramAlertCode, status: number | null = null) {
    super(status === null ? `telegram alert: ${code}` : `telegram alert: ${code}, status ${status}`);
    this.name = 'TelegramAlertError';
    this.code = code;
    this.status = status;
  }
}

const LOOPBACK_HOSTS: Record<string, true> = { '127.0.0.1': true, localhost: true, '[::1]': true };

export function resolveTelegramApiBase(raw: string | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) return TELEGRAM_API_BASE;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new TelegramAlertError('alert-config');
  }
  if (url.protocol !== 'http:' || !Object.hasOwn(LOOPBACK_HOSTS, url.hostname) || url.username || url.password || url.search || url.hash) {
    throw new TelegramAlertError('alert-config');
  }
  return url.origin;
}

export interface TelegramAlertOptions {
  token: string | undefined;
  chatId: string | undefined;
  text: string;
  apiBase?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export async function sendTelegramAlert({ token, chatId, text, apiBase, fetchImpl = fetch, timeoutMs = 5000 }: TelegramAlertOptions): Promise<void> {
  const base = resolveTelegramApiBase(apiBase);
  if (!token?.trim() || !chatId?.trim()) throw new TelegramAlertError('alert-not-configured');
  const body = JSON.stringify({
    chat_id: chatId.trim(),
    text: text.length > TELEGRAM_MAX_TEXT ? `${text.slice(0, TELEGRAM_MAX_TEXT - 1)}…` : text,
    link_preview_options: { is_disabled: true },
  });
  let res: Response;
  try {
    res = await fetchImpl(`${base}/bot${token.trim()}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new TelegramAlertError('alert-failed');
  }
  if (res.status !== 200) {
    await res.body?.cancel().catch(() => {});
    throw new TelegramAlertError('alert-failed', res.status);
  }
  let ok = false;
  try {
    ok = (await res.json())?.ok === true;
  } catch {
    ok = false;
  }
  if (!ok) throw new TelegramAlertError('alert-failed', res.status);
}
