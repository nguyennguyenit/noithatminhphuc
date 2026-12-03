// Renders a post body the way the build does: Astro's Markdown content entry type calls
// `createMarkdownProcessor({ image, ...config.markdown })` of @astrojs/markdown-remark and stores
// the result as `entry.rendered.html`. Same package (resolved from astro's own dependencies, as
// blog-fixtures.mjs does for js-yaml), Astro's defaults, then the site's `markdown` options from
// astro.config.mjs (none today), so the content gate tests read the HTML a build would produce.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const fromAstro = createRequire(createRequire(import.meta.url).resolve('astro/package.json'));
const { createMarkdownProcessor, markdownConfigDefaults } = await import(pathToFileURL(fromAstro.resolve('@astrojs/markdown-remark')).href);
const { default: siteConfig } = await import('../../astro.config.mjs');
const processor = await createMarkdownProcessor({ ...markdownConfigDefaults, ...siteConfig.markdown });

/** HTML of a Markdown body, as `entry.rendered.html`. */
export async function renderMarkdown(body) {
  return (await processor.render(body)).code;
}
