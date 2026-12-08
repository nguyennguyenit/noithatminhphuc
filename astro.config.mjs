// @ts-check
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { blogFrontmatter } from './src/lib/analytics/blog-frontmatter-plugin.ts';
import cloudflare from '@astrojs/cloudflare';
import { resolveSiteUrl } from './src/lib/seo/site-url.ts';

// Paths of the built pages that carry `<meta name="robots" content="noindex...">`: the blog before
// its first published post, and any category with no model yet (the page decides that from its
// model count, so a category leaves this set as soon as a model is mapped to it). Filled from the
// built HTML in `astro:build:done`, which runs before the sitemap integration's (integrations run
// in order). Blog posts: every published post has a page and is listed; a draft has no page, so
// it never is (src/lib/blog/select-posts.ts).
const noindexPaths = new Set();
/** @returns {import('astro').AstroIntegration} */
const collectNoindexPages = () => ({
  name: 'collect-noindex-pages',
  hooks: {
    'astro:build:done': ({ dir, pages }) => {
      for (const { pathname } of pages) {
        const file = new URL(`${pathname}index.html`, dir);
        if (existsSync(file) && /<meta name="robots" content="[^"]*noindex/.test(readFileSync(file, 'utf8'))) {
          noindexPaths.add(`/${pathname}`);
        }
      }
    },
  },
});

// Every page is prerendered from the catalog (src/lib/catalog/build-catalog.ts) except
// /lien-he and the three /api/* endpoints, rendered on demand by the Cloudflare Worker
// (wrangler.jsonc). `site` is the www origin; see src/lib/seo/site-url.ts for the
// local-measurement override.
export default defineConfig({
  site: resolveSiteUrl(process.env),
  output: 'static',
  adapter: cloudflare({
    // fetch from the adapter's handler plus `scheduled` for the Cron Triggers (wrangler.jsonc).
    workerEntryPoint: { path: 'src/worker.ts' },
    // No astro:assets images today: sharp at build time only, nothing at runtime (the default).
    imageService: 'compile',
  }),
  integrations: [
    collectNoindexPages(),
    sitemap({
      changefreq: 'weekly',
      priority: 0.7,
      // A noindex page is never listed.
      filter: (page) => !noindexPaths.has(new URL(page).pathname),
    }),
  ],
  vite: {
    plugins: [tailwindcss(), blogFrontmatter()],
  },
});
