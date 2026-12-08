// Vite plugin behind `virtual:blog-frontmatter` (blog-route-slugs.ts): the frontmatter block of
// every src/content/blog/*.md, read with node:fs when the bundle is built. Only the frontmatter is
// put in the bundle, so the on-demand Worker does not carry the posts' text.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ID = 'virtual:blog-frontmatter';
const RESOLVED = '\0' + ID;

export function blogFrontmatter(root = process.cwd()) {
  const dir = path.join(root, 'src/content/blog');
  return {
    name: 'blog-frontmatter',
    resolveId(id: string) {
      return id === ID ? RESOLVED : undefined;
    },
    load(id: string) {
      if (id !== RESOLVED) return undefined;
      const blocks = readdirSync(dir)
        .filter((name) => name.endsWith('.md'))
        .sort()
        .map((name) => /^---\r?\n[\s\S]*?\r?\n---/.exec(readFileSync(path.join(dir, name), 'utf8'))?.[0] ?? '');
      return `export const blogFrontmatters = ${JSON.stringify(blocks)};`;
    },
  };
}
