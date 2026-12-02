// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import cloudflare from '@astrojs/cloudflare';
import { resolveSiteUrl } from './src/lib/seo/site-url.ts';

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
    sitemap({
      changefreq: 'weekly',
      priority: 0.7,
      // The blog has no posts yet (noindex placeholder).
      filter: (page) => !/\/blog(\/|$)/.test(new URL(page).pathname),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
