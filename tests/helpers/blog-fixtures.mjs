// Reads a Markdown post the way the `blog` collection does: YAML frontmatter (js-yaml, the parser
// Astro's frontmatter uses, resolved from astro's own dependencies) and the raw body.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const yaml = createRequire(createRequire(import.meta.url).resolve('astro/package.json'))('js-yaml');

/** `{ frontmatter, body }` of Markdown source text. */
export function parsePost(source) {
  const m = source.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error('no frontmatter block');
  return { frontmatter: yaml.load(m[1]) ?? {}, body: m[2] };
}

export const FIXTURE_DIR = new URL('../fixtures/blog/', import.meta.url);
export const readFixture = (name) => parsePost(readFileSync(new URL(name, FIXTURE_DIR), 'utf8'));
