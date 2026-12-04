// What the visible-copy ledger (tests/helpers/copy-ledger.mjs) does NOT read, and why. Every
// attribute, every meta and every JSON-LD value is copy by default; these lists name the technical
// ones, which no visitor sees or hears and no crawler shows. An attribute missing from the list is
// read, so a new technical attribute shows up as a ledger diff for the reviewer to add here, never
// as a claim that slips through.

/** Attributes that hold a URL the browser fetches or goes to; never shown as text. */
export const URL_ATTRIBUTES = new Set([
  'href', 'src', 'srcset', 'action', 'formaction', 'poster', 'cite', 'ping', 'background', 'data', 'manifest', 'codebase',
  'xmlns', 'xmlns:xlink', 'xlink:href', 'itemtype', 'itemid',
  // ProductImageGallery: the image URL its script puts in the main <img src>.
  'data-gallery-thumb',
]);

/**
 * Attributes that are not copy, whatever they hold, by reason:
 * - a hook for styles or scripts: class, id, style, slot, part, is, nonce, data-astro-* (Astro's
 *   scoped-style hooks, by prefix);
 * - a URL: URL_ATTRIBUTES;
 * - a keyword, a reference or a number the browser interprets: type, name, rel, role, for, ...;
 * - a state or a reference of accessibility (aria-hidden, aria-expanded, aria-controls, ...);
 *   the aria-* that hold words (aria-label, aria-description, aria-valuetext, aria-placeholder,
 *   aria-roledescription) are copy;
 * - the geometry and paint of an svg drawing (d, viewBox, fill, stroke, ...);
 * - the marking of catalog values: data-catalog and data-option-label (a flag on the element whose
 *   text is a catalog value), data-copy-template* (the template of another piece of copy, which is
 *   read through that copy; by prefix).
 * `value` has its own rule (valueIsShown).
 */
export const TECHNICAL_ATTRIBUTES = new Set([
  'class', 'id', 'style', 'slot', 'part', 'is', 'nonce',
  ...URL_ATTRIBUTES,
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
  'data-catalog', 'data-option-label',
]);

/** Inputs whose value is not shown: sent with the form (hidden), or the key a choice sends. */
const VALUE_NOT_SHOWN = new Set(['hidden', 'checkbox', 'radio', 'image', 'file']);

/**
 * True when the value attribute of `tag` (of input type `type`) is on the page: the label of an
 * input button, the text of a text field. An option or a button shows its content, not its value.
 */
export const valueIsShown = (tag, type) => tag === 'input' && !VALUE_NOT_SHOWN.has((type ?? 'text').toLowerCase());

/** The prefix of the lines of attribute `name` of element `el` (tag `tag`), or null when it is not copy. */
export function attributePrefix(tag, name, el) {
  const key = name.toLowerCase();
  if (TECHNICAL_ATTRIBUTES.has(key) || key.startsWith('data-astro-') || key.startsWith('data-copy-template')) return null;
  if (key === 'value' && !valueIsShown(tag, el.getAttribute('type'))) return null;
  return key === 'title' ? 'title-attr: ' : `${key}: `;
}

/** Metas that are not copy: instructions to browsers, crawlers and tools, and the generator's name. */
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

/** JSON-LD keys whose value is a URL (the last key of the path, [] left out). */
export const URL_JSONLD_KEYS = new Set(['url', 'image', 'logo', 'item', '@id', 'sameAs', 'contentUrl', 'thumbnailUrl', 'embedUrl', 'mainEntityOfPage', 'hasMap', 'urlTemplate', 'downloadUrl', 'license', 'photo']);
export const isUrlJsonLdPath = (path) => URL_JSONLD_KEYS.has(path.split('.').at(-1).replace(/(\[\])+$/u, ''));

/** One absolute URL. A URL is left out only under a URL key: everywhere else it is read. */
export const isUrl = (value) => /^https?:\/\/\S+$/u.test(value);
