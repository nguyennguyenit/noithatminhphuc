// What the visible-copy ledger (tests/helpers/copy-ledger.mjs) does NOT read, and why. Every
// attribute of every element (a script, a stylesheet, a meta and a link too), every meta and every
// JSON-LD value is copy by default; these lists name the technical keys, whose value no visitor
// sees or hears and no crawler shows, or the technical values of a key. No element and no
// attribute is left out whole for its tag. An attribute missing from the list is read, so a new
// technical attribute shows up as a ledger diff for the reviewer to add here, never as a claim
// that slips through.

/** Attributes that hold a URL the browser fetches or goes to; never shown as text. */
export const URL_ATTRIBUTES = new Set([
  'href', 'src', 'srcset', 'action', 'formaction', 'poster', 'cite', 'ping', 'background', 'data', 'manifest', 'codebase',
  'xmlns', 'xmlns:xlink', 'xlink:href', 'itemtype', 'itemid',
]);

/**
 * Attributes that are not copy, whatever they hold, by reason:
 * - a hook for styles or scripts: class, id, slot, part, is, nonce;
 * - a URL: URL_ATTRIBUTES;
 * - a keyword, a reference or a number the browser interprets: type, name, rel, role, for, ...;
 *   property and itemprop name a vocabulary term (og:title, price), the key of a value;
 * - a state or a reference of accessibility (aria-hidden, aria-expanded, aria-controls, ...);
 *   the aria-* that hold words (aria-label, aria-description, aria-valuetext, aria-placeholder,
 *   aria-roledescription) are copy;
 * - the geometry and paint of an svg drawing (d, viewBox, fill, stroke, ...).
 * Not here, read by value (attributePrefix): style (the strings of its declarations are copy, as
 * in a stylesheet), value (valueIsShown), a meta's content (read once, by metaPrefix), the catalog
 * marks, data-gallery-thumb (a URL only). Every other data-* is copy, on any element.
 */
export const TECHNICAL_ATTRIBUTES = new Set([
  'class', 'id', 'slot', 'part', 'is', 'nonce',
  ...URL_ATTRIBUTES,
  'property',
  'type', 'name', 'rel', 'rev', 'target', 'for', 'form', 'list', 'role', 'tabindex', 'accesskey', 'autocomplete', 'method', 'enctype', 'novalidate',
  'loading', 'decoding', 'fetchpriority', 'crossorigin', 'referrerpolicy', 'integrity', 'async', 'defer', 'nomodule', 'blocking', 'as', 'media', 'sizes',
  'lang', 'hreflang', 'srclang', 'dir', 'translate', 'spellcheck', 'inputmode', 'enterkeyhint', 'autocapitalize', 'autocorrect', 'autofocus', 'draggable', 'contenteditable', 'inert',
  'accept', 'accept-charset', 'charset', 'http-equiv', 'scope', 'headers', 'datetime', 'pattern', 'wrap', 'kind', 'shape', 'coords', 'usemap', 'ismap',
  'width', 'height', 'rows', 'cols', 'rowspan', 'colspan', 'span', 'min', 'max', 'step', 'minlength', 'maxlength', 'size', 'start', 'reversed', 'high', 'low', 'optimum',
  'hidden', 'disabled', 'required', 'readonly', 'selected', 'checked', 'multiple', 'open', 'controls', 'autoplay', 'loop', 'muted', 'playsinline', 'preload',
  'popover', 'popovertarget', 'popovertargetaction', 'sandbox', 'allow', 'allowfullscreen', 'frameborder', 'itemscope', 'itemprop', 'itemref',
  'aria-hidden', 'aria-expanded', 'aria-pressed', 'aria-current', 'aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-details', 'aria-owns', 'aria-flowto',
  'aria-live', 'aria-atomic', 'aria-busy', 'aria-relevant', 'aria-haspopup', 'aria-modal', 'aria-selected', 'aria-checked', 'aria-disabled', 'aria-invalid',
  'aria-required', 'aria-readonly', 'aria-multiline', 'aria-multiselectable', 'aria-autocomplete', 'aria-activedescendant', 'aria-errormessage', 'aria-orientation', 'aria-sort',
  'aria-level', 'aria-posinset', 'aria-setsize', 'aria-colcount', 'aria-colindex', 'aria-colspan', 'aria-rowcount', 'aria-rowindex', 'aria-rowspan',
  'aria-valuenow', 'aria-valuemin', 'aria-valuemax',
  'd', 'viewbox', 'preserveaspectratio', 'fill', 'fill-rule', 'fill-opacity', 'clip-rule', 'clip-path', 'mask', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit', 'stroke-opacity', 'opacity', 'transform', 'points', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry',
  'dx', 'dy', 'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform', 'pathlength', 'focusable', 'version', 'xml:space', 'color',
]);

/** Inputs whose value is not shown: sent with the form (hidden), or the key a choice sends. */
const VALUE_NOT_SHOWN = new Set(['hidden', 'checkbox', 'radio', 'image', 'file']);

/**
 * True when the value attribute of element `el` (tag `tag`) is on the page: the label of an input
 * button, the text of a text field, a suggestion the browser lists under an input (an option of a
 * datalist). An option of a select or a button shows its content and sends its value.
 */
export function valueIsShown(tag, el) {
  if (tag === 'input') return !VALUE_NOT_SHOWN.has((el.getAttribute('type') ?? 'text').toLowerCase());
  return tag === 'option' && el.closest('datalist') !== null;
}

/**
 * The prefix of the lines of attribute `name` of element `el` (tag `tag`), or null when it is not
 * copy. A technical key aside, an attribute is left out only for what its value is:
 * - data-copy-template*: the template of another piece of copy, read through that copy (a claim
 *   in it makes the copy not fit, and the copy is read as it is, the mark check fails);
 * - data-catalog: the flag on an element whose text is a catalog value ("" or "true");
 * - data-gallery-thumb: the image URL ProductImageGallery's script puts in the main <img src>;
 * - value: where it is not shown (valueIsShown);
 * - a meta's content: read once, under the meta's name (metaPrefix), not as an attribute.
 * The style attribute is read by the caller: the strings of its declarations (`style: `).
 */
export function attributePrefix(tag, name, el) {
  const key = name.toLowerCase();
  const value = el.getAttribute(name) ?? '';
  if (TECHNICAL_ATTRIBUTES.has(key) || key.startsWith('data-copy-template')) return null;
  if (key === 'data-catalog' && /^(true)?$/iu.test(value.trim())) return null;
  if (key === 'data-gallery-thumb' && isUrl(value.trim())) return null;
  if (key === 'value' && !valueIsShown(tag, el)) return null;
  if (key === 'content' && tag === 'meta') return null;
  return key === 'title' ? 'title-attr: ' : `${key}: `;
}

/**
 * Metas that are not copy: instructions to browsers, crawlers and tools, and the generator's name.
 * A meta with no name, property or itemprop (http-equiv: a pragma to the browser; charset) has no
 * copy in its content either.
 */
export const META_NOT_COPY = new Set([
  'viewport', 'robots', 'googlebot', 'bingbot', 'generator', 'theme-color', 'color-scheme', 'referrer', 'format-detection', 'csrf-token',
  'google-site-verification', 'msvalidate.01', 'yandex-verification', 'facebook-domain-verification', 'fb:app_id', 'fb:pages',
  'msapplication-tilecolor', 'msapplication-config', 'msapplication-tileimage', 'apple-mobile-web-app-capable', 'mobile-web-app-capable', 'apple-mobile-web-app-status-bar-style',
]);

/** The prefix of a meta's lines (`meta description: `, `og:title: `), or null when it is not copy. */
export function metaPrefix(meta) {
  const key = meta.getAttribute('name') ?? meta.getAttribute('property') ?? meta.getAttribute('itemprop');
  if (!key || META_NOT_COPY.has(key.toLowerCase())) return null;
  return /^(og|twitter|article|product|fb):/u.test(key) ? `${key}: ` : `meta ${key}: `;
}

/** Meta keys whose value is a URL: og:url, og:image, og:image:secure_url, twitter:image, ... */
export const isUrlMetaKey = (key) => /^(og|twitter):(url|image|video|audio|player)(:(url|secure_url|src|stream))?$/u.test(key);

/** JSON-LD keys whose value is a URL (the last key of the path, [] left out); @context names the vocabulary. */
export const URL_JSONLD_KEYS = new Set(['@context', 'url', 'image', 'logo', 'item', '@id', 'sameAs', 'contentUrl', 'thumbnailUrl', 'embedUrl', 'mainEntityOfPage', 'hasMap', 'urlTemplate', 'downloadUrl', 'license', 'photo']);
export const isUrlJsonLdPath = (path) => URL_JSONLD_KEYS.has(path.split('.').at(-1).replace(/(\[\])+$/u, ''));

/** One absolute URL. A URL is left out only under a URL key: everywhere else it is read. */
export const isUrl = (value) => /^https?:\/\/\S+$/u.test(value);
