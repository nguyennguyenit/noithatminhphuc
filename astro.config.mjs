// @ts-check
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { blogFrontmatter } from './src/lib/analytics/blog-frontmatter-plugin.ts';
import cloudflare from '@astrojs/cloudflare';
import { resolveSiteUrl } from './src/lib/seo/site-url.ts';
import { contentLastmod } from './src/lib/seo/sitemap-lastmod.ts';

// Facts the sitemap needs from the built pages, read from their HTML in `astro:build:done`, which
// runs before the sitemap integration's (integrations run in order):
// - `noindexPaths`: pages carrying `<meta name="robots" content="noindex...">`: the blog before its
//   first published post, and any category with no model yet (the page decides that from its
//   model count, so a category leaves this set as soon as a model is mapped to it). Blog posts:
//   every published post has a page and is listed; a draft has no page, so it never is
//   (src/lib/blog/select-posts.ts).
// - `lastmodByPath`: the content date a page states (a blog post's updatedAt, else publishedAt;
//   src/lib/seo/sitemap-lastmod.ts). A page with none gets no lastmod, never the build date.
const noindexPaths = new Set();
const lastmodByPath = new Map();
/** @returns {import('astro').AstroIntegration} */
const collectPageFacts = () => ({
  name: 'collect-page-facts',
  hooks: {
    'astro:build:done': ({ dir, pages }) => {
      for (const { pathname } of pages) {
        const file = new URL(`${pathname}index.html`, dir);
        if (!existsSync(file)) continue;
        const html = readFileSync(file, 'utf8');
        if (/<meta name="robots" content="[^"]*noindex/.test(html)) noindexPaths.add(`/${pathname}`);
        const lastmod = contentLastmod(html);
        if (lastmod) lastmodByPath.set(`/${pathname}`, lastmod);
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
    collectPageFacts(),
    sitemap({
      changefreq: 'weekly',
      priority: 0.7,
      // A noindex page is never listed.
      filter: (page) => !noindexPaths.has(new URL(page).pathname),
      serialize: (item) => {
        const lastmod = lastmodByPath.get(new URL(item.url).pathname);
        return lastmod ? { ...item, lastmod } : item;
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss(), blogFrontmatter()],
  },
});
