// Copy that mixes fixed words with catalog values (a model title, a price, a model count) or the
// build year, built from its parts so the position of each value is known. `text` is what the page
// shows; `template` is the same text with each marked value replaced by its placeholder. The page
// writes the template next to the text (data-copy-template on the element, a meta, a JSON-LD block;
// data-copy-template-alt, -aria-label, -title for those attributes: copyAttribute()), and the
// visible-copy ledger (tests/copy-ledger.txt, read by tests/helpers/copy-ledger.mjs) records the
// template: a price refresh never changes the ledger, while every fixed word around a value, a
// digit included, stays in it, and a sentence added to the copy is a new line.
//
//   copyText`${catalog(models.length)} mẫu, giá từ ${catalog(formatPrice(from))}. Gọi 0799 169 486.`
//   -> text "21 mẫu, giá từ 95.000 đ. Gọi 0799 169 486."
//      template "[catalog] mẫu, giá từ [catalog]. Gọi 0799 169 486."
//
// Plain strings and numbers inside copyText are fixed copy (a category name, an image number);
// mark a value with catalog() only when it comes from the catalog. tests/dist/copy-ledger.test.mjs
// checks every marked value of the build is one (a model title, an option label, a price, a count).

export const CATALOG_PLACEHOLDER = '[catalog]';
export const BUILD_YEAR_PLACEHOLDER = '[năm build]';

export class CopyText {
  readonly text: string;
  readonly template: string;
  /** What JSON carries (JSON-LD): the value itself, so a price stays a number. */
  readonly #json: string | number;

  constructor(text: string, template: string, json: string | number = text) {
    this.text = text;
    this.template = template;
    this.#json = json;
  }

  toString(): string {
    return this.text;
  }

  toJSON(): string | number {
    return this.#json;
  }
}

export type Copy = string | CopyText;

/** A catalog value: shown as it is, recorded as [catalog]. */
export const catalog = (value: string | number): CopyText => new CopyText(String(value), CATALOG_PLACEHOLDER, value);

/** The build year (the footer's ©): recorded as [năm build], so 1 January does not change the ledger. */
export const buildYear = (year: number): CopyText => new CopyText(String(year), BUILD_YEAR_PLACEHOLDER, year);

/** Copy from fixed words and values; a CopyText part keeps its marks. */
export function copyText(strings: TemplateStringsArray, ...parts: Array<string | number | CopyText>): CopyText {
  let text = strings[0];
  let template = strings[0];
  parts.forEach((part, i) => {
    text += String(part) + strings[i + 1];
    template += (part instanceof CopyText ? part.template : String(part)) + strings[i + 1];
  });
  return new CopyText(text, template);
}

/** The template of a piece of copy; undefined when it holds no marked value (no attribute then). */
export const templateOf = (copy: Copy): string | undefined => (copy instanceof CopyText && copy.template !== copy.text ? copy.template : undefined);

/**
 * The attribute `name` with its text, plus its data-copy-template-<name> when the copy is marked.
 * Any attribute the ledger reads: alt, aria-label, title, and a data-* a script shows or a catalog
 * value the page keeps for its scripts (data-quote-product, data-price, data-order).
 */
export function copyAttribute(name: string, copy: Copy): Record<string, string> {
  const template = templateOf(copy);
  return template === undefined ? { [name]: String(copy) } : { [name]: String(copy), [`data-copy-template-${name}`]: template };
}

/** data-copy-template of a JSON-LD block: its JSON with each marked value replaced by its template. */
export function jsonLdTemplate(data: unknown): string {
  return JSON.stringify(data, function (this: Record<string, unknown>, key: string, value: unknown) {
    const raw = this[key];
    return raw instanceof CopyText ? raw.template : value;
  });
}
