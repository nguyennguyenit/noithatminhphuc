// Text of a lead as sent to Telegram and written as the POS note. Pure functions, Web-standard only.
// Customer text can never pose as a system line: the note sits in a block under a fixed
// "Ghi chú:" line with every line prefixed by "> ", one-line fields carry no line breaks
// (validate.ts). Telegram gets plain text with `http(s)://` defanged.
// The Telegram text always fits TELEGRAM_TEXT_BUDGET (< 4096, Telegram's limit in UTF-16 units):
// status lines (receipt, POS flag, breaker warning) come first and are never cut; customer text is
// cut after defanging, by code point, ending with "…".
import type { ValidLead } from './validate.ts';

export const TELEGRAM_TEXT_BUDGET = 4000;
const NAME_SHOWN_MAX = 200;
const PRODUCT_SHOWN_MAX = 400;
const PAGE_SHOWN_MAX = 300;

/** `text` cut to at most `max` UTF-16 units, never inside a surrogate pair, ending with "…" when cut. */
export function fitText(text: string, max: number): string {
  if (text.length <= max) return text;
  let out = '';
  for (const ch of text) {
    if (out.length + ch.length > max - 1) break;
    out += ch;
  }
  return `${out}…`;
}

/** `http(s)://` → `hxxp(s)://` in customer text shown in Telegram, so it is not a clickable link. */
export function defang(text: string): string {
  return text.replace(/\bhttp(s?):\/\//gi, 'hxxp$1://');
}

export function productLine(lead: Pick<ValidLead, 'productSlug' | 'productName'>): string {
  if (!lead.productSlug && !lead.productName) return '—';
  if (lead.productSlug && lead.productName && lead.productName !== lead.productSlug) return `${lead.productName} (${lead.productSlug})`;
  return lead.productName ?? lead.productSlug ?? '—';
}

/**
 * The note as a quoted block: "Ghi chú:", then each note line as "> line". With `budget`, whole
 * lines are kept while they fit and the first one that does not is cut with "…".
 */
export function noteLines(note: string, show: (line: string) => string = (line) => line, budget = Infinity): string[] {
  if (!note) return ['Ghi chú: —'];
  const out = ['Ghi chú:'];
  let used = out[0].length;
  for (const line of note.split('\n')) {
    const quoted = `> ${show(line)}`;
    const room = budget - used - 1;
    if (quoted.length <= room) {
      out.push(quoted);
      used += quoted.length + 1;
      continue;
    }
    if (room >= 3) out.push(`> ${fitText(show(line), room - 2)}`);
    break;
  }
  return out;
}

/** POS note: full customer text (POS has no small limit), note quoted, URLs kept as typed. */
export function composePosNote(receipt: string, lead: ValidLead): string {
  return [`Lead từ web, chưa xác minh — mã ${receipt}`, `Sản phẩm: ${productLine(lead)}`, ...noteLines(lead.note), `Trang: ${lead.pageUrl ?? '—'}`].join('\n');
}

export interface TelegramTextInput {
  receipt: string;
  posFlag: string;
  warning: string | null;
  lead: Pick<ValidLead, 'name' | 'phone' | 'note' | 'productSlug' | 'productName' | 'pageUrl'>;
}

export function composeTelegramText({ receipt, posFlag, warning, lead }: TelegramTextInput): string {
  const status = [`Lead web mới — mã ${receipt}`, `POS: ${posFlag}`, ...(warning ? [warning] : [])];
  const customer = [
    `Tên: ${fitText(defang(lead.name), NAME_SHOWN_MAX)}`,
    `SĐT: ${lead.phone}`,
    `Sản phẩm: ${fitText(defang(productLine(lead)), PRODUCT_SHOWN_MAX)}`,
  ];
  const page = `Trang: ${lead.pageUrl ? fitText(defang(lead.pageUrl), PAGE_SHOWN_MAX) : '—'}`;
  // Two newlines join the note block to the lines around it.
  const noteBudget = TELEGRAM_TEXT_BUDGET - [...status, ...customer, page].join('\n').length - 2;
  return [...status, ...customer, ...noteLines(lead.note, defang, noteBudget), page].join('\n');
}
