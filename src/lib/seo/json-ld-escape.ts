// JSON for an inline <script type="application/ld+json">. Escaping "<" as \u003c keeps any
// "</script>" or "<!--" inside a value (product names, option labels come from POS) from
// closing the element; JSON.parse reads the escape back unchanged.
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
