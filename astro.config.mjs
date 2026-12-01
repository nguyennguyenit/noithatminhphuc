// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
import { resolveSiteUrl } from './src/lib/seo/site-url.ts';

// Every page is prerendered from the catalog (src/lib/catalog/build-catalog.ts) except
// /lien-he, rendered on demand for its form endpoint. `site` is the www origin; see
// src/lib/seo/site-url.ts for the local-measurement override.
export default defineConfig({
  site: resolveSiteUrl(process.env),
  output: 'static',
  adapter: vercel({
    webAnalytics: { enabled: true },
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
