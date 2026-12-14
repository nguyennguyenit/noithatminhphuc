// Validation of a lead submitted by the "Liên hệ đặt hàng" form (POST /api/lead).
// Pure functions, no I/O: the handler calls them before anything is stored or sent.
// Field names match the form (src/components/lead/LeadForm.astro):
//   name, phone, note, product (slug), product_name, page_url, submission_id, consent,
//   contact_hp_field (honeypot: a name browsers do not autofill, unlike `website`/`url`).

export const HOTLINE = '0799169486';
export const HONEYPOT_FIELD = 'contact_hp_field';

export const NAME_MAX = 80;
export const NOTE_MAX = 1000;
export const PRODUCT_SLUG_MAX = 120;
export const PRODUCT_NAME_MAX = 160;
export const PAGE_URL_MAX = 500;
/** Longest pathname kept, measured after URL normalisation and percent-encoding. */
export const PAGE_PATH_MAX = 200;

export type LeadField = 'name' | 'phone' | 'note' | 'product' | 'product_name' | 'submission_id' | 'consent';
export type FieldErrors = Partial<Record<LeadField, string>>;

export interface ValidLead {
  name: string;
  /** Normalised Vietnamese mobile number, always `0xxxxxxxxx` (10 digits). */
  phone: string;
  note: string;
  productSlug: string | null;
  productName: string | null;
  pageUrl: string | null;
  /** UUID from the form; null when the browser sent none (no-JS submit), the handler then makes one. */
  submissionId: string | null;
}

export type ValidationResult = { ok: true; lead: ValidLead } | { ok: false; errors: FieldErrors };

export type RawLead = Record<string, unknown>;

// Mobile prefixes in use in Vietnam: 03x, 05x, 07x, 08x, 09x.
const VN_MOBILE = /^0[35789]\d{8}$/;
const PHONE_SEPARATORS = /[\s.\-()]/g;
const SLUG = /^[a-z0-9-]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Characters that can break a one-line field into several lines or reorder/hide text in the
// Telegram message and the POS note: every control character (Cc: \r \n \t NUL, DEL, C1…), line
// and paragraph separators (U+2028/2029), every format character (Cf: bidi overrides and
// isolates, LRM/RLM, zero-width space/joiners, word joiner, BOM…), and U+034F (combining grapheme
// joiner, invisible). Other combining marks (Mn) stay: decomposed Vietnamese needs them.
const SINGLE_LINE_FORBIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\u034F]/u;
// In the note: everything above except \n, which is kept (\r\n and U+2028/2029 become \n first).
const NOTE_FORBIDDEN = /\p{Cf}|\u034F|(?!\n)\p{Cc}/gu;

/** Origins whose URLs `page_url` may carry; relative paths resolve against the first. */
export const SITE_ORIGINS: readonly string[] = ['https://noithatminhphuc.vn', 'https://www.noithatminhphuc.vn'];

/** True when a one-line field carries a control, line-break or format character. */
export function hasForbiddenChars(raw: unknown): boolean {
  return typeof raw === 'string' && SINGLE_LINE_FORBIDDEN.test(raw);
}

/**
 * `0799169486`, `+84799169486`, `84 799 169 486`, `0799.169.486`, `0799-169-486` → `0799169486`.
 * Anything else (letters, too short/long, landline or unknown prefix) → null.
 */
export function normalizeVnPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let digits = raw.trim().replace(PHONE_SEPARATORS, '');
  if (digits.startsWith('+84')) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith('84') && digits.length === 11) digits = `0${digits.slice(2)}`;
  return VN_MOBILE.test(digits) ? digits : null;
}

function text(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim() : '';
}

/** Multi-line note: line breaks normalised to \n, tabs to spaces, other control/format characters dropped. */
export function cleanNote(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\r\n|[\u2028\u2029]/g, '\n').replace(/\t/g, ' ').replace(NOTE_FORBIDDEN, '').trim();
}

/** True when the hidden honeypot field carries any value (a bot filled every input). */
export function isHoneypotFilled(raw: RawLead): boolean {
  const value = raw[HONEYPOT_FIELD];
  return typeof value === 'string' ? value.length > 0 : value !== undefined && value !== null && value !== '';
}

/**
 * Keeps only the pathname of `page_url` when it points at this site: a relative path, or an absolute
 * URL whose origin is a site origin or one of `extraOrigins` (the request's own origin). Anything
 * else, or a value carrying whitespace/control characters, is dropped (not an error): it is context
 * for the shop, not something the customer typed. Query and hash are never kept.
 */
export function sanitizePageUrl(raw: unknown, extraOrigins: readonly string[] = []): string | null {
  if (typeof raw !== 'string' || SINGLE_LINE_FORBIDDEN.test(raw)) return null;
  const value = raw.trim();
  if (!value || value.length > PAGE_URL_MAX || /\s/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value, SITE_ORIGINS[0]);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  if (!SITE_ORIGINS.includes(url.origin) && !extraOrigins.includes(url.origin)) return null;
  // ":" or "//" in a path can only be an embedded URL, never a page of this site.
  if (url.pathname.length > PAGE_PATH_MAX || url.pathname.includes(':') || url.pathname.includes('//')) return null;
  return url.pathname;
}

export function validateLead(raw: RawLead, { extraOrigins = [] }: { extraOrigins?: readonly string[] } = {}): ValidationResult {
  const errors: FieldErrors = {};
  const lineBreak = 'chứa ký tự xuống dòng hoặc ký tự điều khiển';

  const name = text(raw.name);
  if (!name) errors.name = 'Vui lòng nhập họ tên';
  else if (hasForbiddenChars(raw.name)) errors.name = `Họ tên ${lineBreak}`;
  else if (name.length > NAME_MAX) errors.name = `Họ tên tối đa ${NAME_MAX} ký tự`;

  const phone = hasForbiddenChars(raw.phone) ? null : normalizeVnPhone(raw.phone);
  if (!phone) errors.phone = 'Số điện thoại di động Việt Nam không hợp lệ (vd 0799 169 486)';

  const note = cleanNote(raw.note);
  if (note.length > NOTE_MAX) errors.note = `Ghi chú tối đa ${NOTE_MAX} ký tự`;

  const productSlug = text(raw.product);
  if (hasForbiddenChars(raw.product) || (productSlug && (productSlug.length > PRODUCT_SLUG_MAX || !SLUG.test(productSlug)))) errors.product = 'Mã sản phẩm không hợp lệ';

  const productName = text(raw.product_name);
  if (hasForbiddenChars(raw.product_name)) errors.product_name = `Tên sản phẩm ${lineBreak}`;
  else if (productName.length > PRODUCT_NAME_MAX) errors.product_name = `Tên sản phẩm tối đa ${PRODUCT_NAME_MAX} ký tự`;

  const submissionId = text(raw.submission_id);
  if (hasForbiddenChars(raw.submission_id) || (submissionId && !UUID.test(submissionId))) errors.submission_id = 'Mã lần gửi không hợp lệ';

  if (raw.consent !== 'on') errors.consent = 'Vui lòng đồng ý để Minh Phúc liên hệ báo giá';

  if (Object.keys(errors).length > 0 || !phone) return { ok: false, errors };
  return {
    ok: true,
    lead: {
      name,
      phone,
      note,
      productSlug: productSlug || null,
      productName: productName || null,
      pageUrl: sanitizePageUrl(raw.page_url, extraOrigins),
      submissionId: submissionId ? submissionId.toLowerCase() : null,
    },
  };
}
