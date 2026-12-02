// POST /api/lead as a pure function of (request, env, fetch, store, clock) so it is testable
// without a server. Order: cross-site (Origin not this site / Sec-Fetch-Site: cross-site) → 403 →
//   parse (JSON or form-urlencoded, ≤ 16 KB counted in bytes while streaming) → honeypot filled: fake OK, nothing sent/stored →
//   validate (400 + per-field errors) → store config → rate limit HMAC(LEAD_IP_SALT, clientIp)
//   5 / 10 min, or one shared "unknown" bucket of 20 / 10 min when the platform gave no IP (429) →
//   claim submission_id (already delivered: same receipt; in progress: 409) → receipt code →
//   breaker count → POS (only LEAD_POS_WRITE=on with a key, breaker closed) → Telegram, always,
//   with the POS flag.
// The client IP is never read from request headers (cf-connecting-ip, x-forwarded-for, x-real-ip
// are client-controlled unless the platform overwrites them): the route adapter passes the address
// its platform adapter trusts (Astro `context.clientAddress`).
// The lead counts as received when Telegram or POS got it. Neither → 503 with the Zalo/hotline
// fallback, never a fake OK. JSON request → JSON `{ok, receipt}`; form without JS → 303 to
// /cam-on?ma=<receipt> (errors → 303 /lien-he?loi=1).
// Logs carry only the receipt and short codes: no name, phone, note, key or token.
// Platform-neutral (Cloudflare Workers, Node, tests): only Web APIs (Request/Response, fetch, URL,
// crypto.subtle, crypto.getRandomValues/randomUUID, TextEncoder); no node:*, no process.env.
// Env arrives as a parameter; the route adapter (src/pages/api/lead.ts) decides where it comes from.
import { HOTLINE, SITE_ORIGINS, isHoneypotFilled, validateLead, type RawLead, type ValidLead } from './validate.ts';
import { resolveLeadStore, type LeadStore } from './store.ts';
import { registerLead, registerPosWrite, type BreakerCheck } from './breaker.ts';
import { PosLeadError, resolvePosLeadConfig, writeLeadToPos } from './pos-lead-client.ts';
import { TelegramLeadError, isTelegramConfigured, sendTelegramLead } from './telegram-lead.ts';

export const RATE_LIMIT_MAX = 5;
/** Total for every request without a client IP, all sharing one bucket. */
export const UNKNOWN_IP_RATE_LIMIT_MAX = 20;
// Never equal to an HMAC hex key.
const UNKNOWN_IP_RATE_KEY = 'ip:unknown';
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const MAX_BODY_BYTES = 16 * 1024;
export const ZALO_URL = `https://zalo.me/${HOTLINE}`;
const FALLBACK_MESSAGE = `Chưa gửi được yêu cầu. Anh/chị vui lòng nhắn Zalo hoặc gọi ${HOTLINE} để được báo giá ngay.`;

export type LeadEnv = Record<string, string | undefined>;
export type LeadLog = (level: 'info' | 'warn' | 'error', message: string) => void;

export interface HandleLeadOptions {
  request: Request;
  env: LeadEnv;
  fetchImpl?: typeof fetch;
  /** Defaults to the store selected by LEAD_STORE. */
  store?: LeadStore;
  now?: () => number;
  /**
   * Client IP from the platform adapter (Astro `context.clientAddress`), never from request
   * headers. null/empty → the shared "unknown" rate-limit bucket.
   */
  clientIp: string | null;
  log?: LeadLog;
  posTimeoutMs?: number;
  telegramTimeoutMs?: number;
}

// When LEAD_IP_SALT is missing the rate limit still runs, keyed by an HMAC with a random salt
// made on first use in this isolate/instance: the hash cannot be reversed offline, and the
// memory store is per instance anyway, so nothing is lost by the salt changing between instances.
// Made lazily: Workers forbid generating random values at global scope.
let instanceSalt: Uint8Array<ArrayBuffer> | null = null;
const hmacKeys = new Map<string, Promise<CryptoKey>>();

const RECEIPT_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, no I/O/0/1

/** Short receipt code shown to the customer and written in Telegram and the POS note: `MP-XXXXXX`. */
export function makeReceiptCode(): string {
  let code = '';
  for (const byte of crypto.getRandomValues(new Uint8Array(6))) code += RECEIPT_ALPHABET[byte & 31];
  return `MP-${code}`;
}

async function ipKey(ip: string, salt: string | undefined): Promise<string> {
  const configured = salt?.trim();
  const cacheKey = configured ? `env:${configured}` : 'instance';
  let key = hmacKeys.get(cacheKey);
  if (!key) {
    const raw = configured ? new TextEncoder().encode(configured) : (instanceSalt ??= crypto.getRandomValues(new Uint8Array(32)));
    key = crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    hmacKeys.set(cacheKey, key);
  }
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await key, new TextEncoder().encode(ip)));
  let hex = '';
  for (const byte of mac.subarray(0, 16)) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

type Parsed = { ok: true; fields: RawLead; json: boolean } | { ok: false; status: 400 | 413 | 415; json: boolean };

const FORM_TYPE = 'application/x-www-form-urlencoded';
const JSON_TYPE = 'application/json';

/**
 * Reads the body as UTF-8 text, counting bytes as they stream in: past `MAX_BODY_BYTES` the stream
 * is cancelled (never read to the end) whatever content-length claimed. Invalid UTF-8 → 400.
 */
async function readBodyText(body: ReadableStream<Uint8Array> | null): Promise<{ text: string } | { status: 400 | 413 }> {
  if (!body) return { text: '' };
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return { status: 413 };
      }
      text += decoder.decode(value, { stream: true });
    }
    return { text: text + decoder.decode() };
  } catch {
    await reader.cancel().catch(() => {});
    return { status: 400 };
  } finally {
    reader.releaseLock();
  }
}

// Only JSON (the form with JS) and urlencoded (the form without JS) are accepted; multipart and
// anything else, or no content type, → 415 without reading the body.
async function parse(request: Request): Promise<Parsed> {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  // Only a browser form submit (urlencoded) gets redirects; everything else gets JSON.
  const json = type !== FORM_TYPE;
  if (type !== JSON_TYPE && type !== FORM_TYPE) return { ok: false, status: 415, json };
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
    await request.body?.cancel().catch(() => {});
    return { ok: false, status: 413, json };
  }
  const read = await readBodyText(request.body);
  if ('status' in read) return { ok: false, status: read.status, json };
  const { text } = read;
  if (!json) return { ok: true, fields: Object.fromEntries(new URLSearchParams(text)), json };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, status: 400, json };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ok: false, status: 400, json };
  return { ok: true, fields: value as RawLead, json };
}

const NO_STORE = { 'cache-control': 'no-store' };

function jsonResponse(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...NO_STORE, ...extra } });
}

function redirect(location: string): Response {
  return new Response(null, { status: 303, headers: { location, ...NO_STORE } });
}

function success(json: boolean, receipt: string): Response {
  return json ? jsonResponse(200, { ok: true, receipt }) : redirect(`/cam-on?ma=${encodeURIComponent(receipt)}`);
}

function failure(json: boolean, status: number, error: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}): Response {
  return json
    ? jsonResponse(status, { ok: false, error, message: FALLBACK_MESSAGE, zalo: ZALO_URL, hotline: HOTLINE, ...extra }, headers)
    : redirect('/lien-he?loi=1');
}

function productLine(lead: ValidLead): string {
  if (!lead.productSlug && !lead.productName) return '—';
  if (lead.productSlug && lead.productName) return `${lead.productName} (${lead.productSlug})`;
  return lead.productName ?? lead.productSlug ?? '—';
}

/**
 * The note as a quoted block: a fixed "Ghi chú:" line, then every note line prefixed with "> ",
 * so customer text can never pose as a system line ("POS: …", "Mã: …").
 */
function noteLines(note: string, show: (line: string) => string = (line) => line): string[] {
  return note ? ['Ghi chú:', ...note.split('\n').map((line) => `> ${show(line)}`)] : ['Ghi chú: —'];
}

/** `http(s)://` → `hxxp(s)://` in customer text shown in Telegram, so it is not a clickable link. */
function defang(text: string): string {
  return text.replace(/\bhttp(s?):\/\//gi, 'hxxp$1://');
}

function breakerWarning(check: BreakerCheck): string | null {
  if (!check.open) return null;
  const why = check.reason === 'pos-writes-per-day' ? 'quá 100 lần ghi POS/ngày' : 'quá 30 lead/giờ';
  return check.justOpened
    ? `CẢNH BÁO: cầu dao POS vừa mở (${why}). Lead vẫn về Telegram nhưng không ghi POS tới khi đổi giá trị LEAD_POS_BREAKER_RESET.`
    : `Cầu dao POS đang mở (${why}); đổi LEAD_POS_BREAKER_RESET để ghi POS lại.`;
}

export async function handleLead({
  request,
  env,
  fetchImpl = fetch,
  store: injectedStore,
  now = Date.now,
  clientIp,
  log = defaultLog,
  posTimeoutMs,
  telegramTimeoutMs,
}: HandleLeadOptions): Promise<Response> {
  let requestOrigin: string[] = [];
  try {
    requestOrigin = [new URL(request.url).origin];
  } catch {
    // relative/invalid request URL: only the site origins count
  }
  // A form on another site posting here: browsers send Origin and/or Sec-Fetch-Site. Requests with
  // neither (curl, very old browsers submitting the form without JS) are still accepted.
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site' || (origin !== null && !SITE_ORIGINS.includes(origin) && !requestOrigin.includes(origin))) {
    return jsonResponse(403, { ok: false, error: 'forbidden-origin' });
  }

  const parsed = await parse(request);
  if (!parsed.ok) return failure(parsed.json, parsed.status, 'bad-request');
  const { fields, json } = parsed;

  if (isHoneypotFilled(fields)) return success(json, makeReceiptCode());

  const checked = validateLead(fields, { extraOrigins: requestOrigin });
  if (!checked.ok) return failure(json, 400, 'invalid', { fields: checked.errors });
  const lead = checked.lead;

  const resolved = resolveLeadStore(env.LEAD_STORE);
  if (!resolved.ok) {
    log('error', `lead: LEAD_STORE value is not supported (${resolved.code})`);
    return failure(json, 503, resolved.code);
  }
  const store = injectedStore ?? resolved.store;

  // Rate limit first: a rejected request never writes to the store, so a flood of 429s cannot
  // push delivered leads (the answer to a retry) out of it.
  const t = now();
  const ip = clientIp?.trim();
  const rateKey = ip ? await ipKey(ip, env.LEAD_IP_SALT) : UNKNOWN_IP_RATE_KEY;
  if (!(await store.hitRateLimit(rateKey, t, ip ? RATE_LIMIT_MAX : UNKNOWN_IP_RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS))) {
    return failure(json, 429, 'rate-limited', {}, { 'retry-after': String(RATE_LIMIT_WINDOW_MS / 1000) });
  }

  // Claim the submission id (atomic check-and-save): a second submit of the same form gets the
  // first receipt once delivered, or 409 while the first is in progress, never a second delivery.
  const receipt = makeReceiptCode();
  const previous = await store.claimSubmission({
    receipt,
    submissionId: lead.submissionId ?? crypto.randomUUID(),
    createdAt: t,
    telegram: 'pending',
    pos: 'pending',
    posError: null,
    telegramError: null,
    posCustomerId: null,
  });
  if (previous) return previous.telegram === 'sent' || previous.pos === 'sent' ? success(json, previous.receipt) : failure(json, 409, 'in-progress');

  const resetMarker = env.LEAD_POS_BREAKER_RESET ?? '';
  let breaker = await registerLead(store, resetMarker, t);

  // POS first: the Telegram message reports what happened there.
  let posFlag: string;
  let posOk = false;
  if (env.LEAD_POS_WRITE !== 'on') {
    posFlag = 'tắt';
    await store.updateLead(receipt, { pos: 'skipped' });
  } else if (breaker.open) {
    posFlag = 'tạm khoá (cầu dao)';
    await store.updateLead(receipt, { pos: 'skipped' });
  } else {
    const config = resolvePosLeadConfig(env);
    if (!config.ok) {
      posFlag = `LỖI ${config.code}`;
      await store.updateLead(receipt, { pos: 'failed', posError: config.code });
    } else {
      try {
        const message = [
          `Lead từ web, chưa xác minh — mã ${receipt}`,
          `Sản phẩm: ${productLine(lead)}`,
          ...noteLines(lead.note),
          `Trang: ${lead.pageUrl ?? '—'}`,
        ].join('\n');
        // Counts each real POS write (create + note, or note only) before it happens, stamped
        // with the clock read now, not when the request started.
        const reserveWrites = async (writes: 1 | 2) => {
          const write = await registerPosWrite(store, resetMarker, now(), writes);
          if (write.open) breaker = write;
          return !write.open;
        };
        const result = await writeLeadToPos({ config: config.config, name: lead.name, phone: lead.phone, message, fetchImpl, timeoutMs: posTimeoutMs, reserveWrites });
        if (!result) {
          posFlag = 'tạm khoá (cầu dao)';
          await store.updateLead(receipt, { pos: 'skipped' });
        } else {
          posOk = true;
          posFlag = result.created ? `đã tạo khách ${result.customerId} + ghi chú` : `đã ghi chú khách ${result.customerId}`;
          await store.updateLead(receipt, { pos: 'sent', posCustomerId: result.customerId });
        }
      } catch (error) {
        const code = error instanceof PosLeadError ? error.code : 'pos-unexpected';
        posFlag = `LỖI ${code}`;
        await store.updateLead(receipt, { pos: 'failed', posError: code });
      }
    }
  }

  const lines = [
    `Lead web mới — mã ${receipt}`,
    `Tên: ${defang(lead.name)}`,
    `SĐT: ${lead.phone}`,
    `Sản phẩm: ${defang(productLine(lead))}`,
    ...noteLines(lead.note, defang),
    `Trang: ${lead.pageUrl ?? '—'}`,
    `POS: ${posFlag}`,
  ];
  const warning = breakerWarning(breaker);
  if (warning) lines.push('', warning);

  let telegramOk = false;
  let telegramCode: string | null = null;
  try {
    await sendTelegramLead({ env, text: lines.join('\n'), fetchImpl, timeoutMs: telegramTimeoutMs });
    telegramOk = true;
    await store.updateLead(receipt, { telegram: 'sent' });
  } catch (error) {
    telegramCode = error instanceof TelegramLeadError ? error.code : 'tg-unexpected';
    await store.updateLead(receipt, { telegram: 'failed', telegramError: telegramCode });
  }

  const posState = posOk ? 'sent' : posFlag;
  if (telegramOk || posOk) {
    log(telegramOk ? 'info' : 'warn', `lead ${receipt}: telegram=${telegramOk ? 'sent' : telegramCode} pos=${posState}`);
    return success(json, receipt);
  }
  log('error', `lead ${receipt}: not delivered, telegram=${telegramCode} pos=${posState}`);
  const notConfigured = !isTelegramConfigured(env);
  return failure(json, 503, notConfigured ? 'lead-not-configured' : 'lead-delivery-failed');
}

function defaultLog(level: 'info' | 'warn' | 'error', message: string): void {
  console[level](`[lead] ${message}`);
}
