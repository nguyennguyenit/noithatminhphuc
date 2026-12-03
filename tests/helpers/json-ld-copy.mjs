// What a JSON-LD block carries as copy, shared by the whole-site scan (readableSources in
// tests/dist/dist-helpers.mjs) and the policy-page guard (tests/helpers/policy-checker.mjs).

/** True for a <script type> that holds JSON-LD: lower-cased, trimmed, parameters after `;` ignored. */
export const isJsonLdType = (type) => (type ?? '').split(';')[0].trim().toLowerCase() === 'application/ld+json';

// Vocabulary keywords: never copy.
const KEYWORDS = new Set(['@context', '@type']);
// Keys whose value is an address: left out only when it is a URL or IRI reference.
const ADDRESS_KEYS = new Set(['@id', 'url', 'sameAs', 'image']);
const IRI = /^(?:https?:\/\/|[#/])/i;

/**
 * Every string of a parsed JSON-LD value, depth first (arrays, nested objects, @graph members,
 * @value), except @context and @type, and @id / url / sameAs / image values that are a URL or IRI
 * (http://, https://, #…, /…). Any other string under those keys is copy and kept.
 */
export function jsonLdStrings(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(jsonLdStrings);
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([k, v]) => {
    if (KEYWORDS.has(k)) return [];
    const strings = jsonLdStrings(v);
    return ADDRESS_KEYS.has(k) ? strings.filter((s) => !IRI.test(s.trim())) : strings;
  });
}
