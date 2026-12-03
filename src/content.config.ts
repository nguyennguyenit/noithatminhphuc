// Content collections. `blog`: one Markdown file per post in src/content/blog/<slug>.md (one level:
// `*.md`, as tests/dist reads it; a file in a subfolder is not loaded), frontmatter
// checked by src/lib/blog/schema.ts. Drafts are loaded but never built (src/lib/blog/load-posts.ts).
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { blogPostSchema } from './lib/blog/schema.ts';

const blog = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/blog' }),
  schema: blogPostSchema,
});

export const collections = { blog };
