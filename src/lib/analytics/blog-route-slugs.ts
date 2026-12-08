// The slug of every published blog post, read from the Markdown frontmatter at build time
// (no astro:content, no node:fs, so the on-demand /lien-he/ page of the Worker can use it too). A post is published when its frontmatter says `draft: false`
// (src/lib/blog/schema.ts: `draft` defaults to true); the build fails on a published post that
// breaks the content gate, so this is the set of posts that have a page (select-posts.ts).
// The files come from the Vite plugin in astro.config.mjs (`blog-frontmatter`), which reads the
// folder at build time and hands over the frontmatter block of each post only, not its body.
import { blogFrontmatters } from 'virtual:blog-frontmatter';

function frontmatter(text: string): string {
  return /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
}

function field(fm: string, name: string): string | undefined {
  const value = new RegExp(`^${name}:\\s*(.*?)\\s*$`, 'm').exec(fm)?.[1];
  return value?.replace(/^["']|["']$/g, '');
}

export function publishedBlogSlugs(): string[] {
  return blogFrontmatters
    .map(frontmatter)
    .filter((fm) => field(fm, 'draft') === 'false')
    .map((fm) => field(fm, 'slug'))
    .filter((slug): slug is string => typeof slug === 'string' && slug.length > 0);
}
