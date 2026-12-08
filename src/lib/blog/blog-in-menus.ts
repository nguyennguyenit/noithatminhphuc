// Whether the header and footer link /blog/: only once at least one post is published, since the
// blog page is an empty noindex placeholder until then (src/pages/blog/index.astro).
// Decided at build time from the frontmatter of the blog collection's files (src/content.config.ts
// loads `src/content/blog/*.md`), and baked into every page, the on-demand /lien-he included: the
// Worker has no Markdown file to read. A published post that fails the content gate fails the
// build (src/lib/blog/select-posts.ts), so in a deployed build `draft: false` means a live post.
import { publishesPost } from './schema.ts';

const frontmatters = import.meta.glob<{ draft?: unknown }>('/src/content/blog/*.md', { eager: true, import: 'frontmatter' });

export const blogInMenus: boolean = Object.values(frontmatters).some(publishesPost);
