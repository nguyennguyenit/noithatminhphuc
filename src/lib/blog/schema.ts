// Frontmatter of a blog post (src/content/blog/<slug>.md), used by the `blog` collection in
// src/content.config.ts and by tests/blog-schema.test.mjs. Plain zod (astro/zod) so node tests can
// import it without Astro's virtual modules.
// - `draft` defaults to true: a post without the flag is never published.
// - `publishedAt` / `updatedAt` may be empty (YAML null) until the owner sets a date.
// - `slug` must equal the file name; the loader checks that (src/lib/blog/select-posts.ts).
// - `sources` are the references the post cites: shown under the post ("Nguồn tham khảo") and put in
//   `BlogPosting.citation`. `priceSurveySources` are the pages the writer read to survey market
//   prices (other shops' listings): kept for review, never shown, never in structured data. A post
//   names at least one URL in either list.
import { z } from 'astro/zod';

/** Lower-case kebab slug: a post slug or a catalog model slug. */
export const KEBAB_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A date, or null when the field is empty or missing. */
const optionalDate = z.preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.date().nullable());

const urls = z.array(z.string().url()).default([]);

export const blogPostSchema = z.object({
  title: z.string().trim().min(1),
  /** <title> of the page when set; `title` otherwise. */
  seoTitle: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1),
  slug: z.string().regex(KEBAB_SLUG, 'slug: lower-case kebab-case, equal to the file name'),
  publishedAt: optionalDate,
  updatedAt: optionalDate,
  intent: z.enum(['commercial', 'informational']),
  /** Cited references, shown under the post and in BlogPosting.citation. */
  sources: urls,
  /** Internal price-survey pages: never shown, never in JSON-LD. */
  priceSurveySources: urls,
  /** Catalog model slugs (src/lib/catalog/model-map.ts); a published post with an unknown one fails the build. */
  relatedProducts: z.array(z.string().regex(KEBAB_SLUG)).default([]),
  /** Link-preview image: a site path (/blog/...) or an https URL. */
  image: z.string().regex(/^(\/[^/]|https:\/\/)/, 'image: site path or https URL').optional(),
  /** Questions shown with the shared FAQ block under the post. */
  faq: z.array(z.object({ q: z.string().trim().min(1), a: z.string().trim().min(1) })).optional(),
  draft: z.boolean().default(true),
}).refine((post) => post.sources.length + post.priceSurveySources.length > 0, {
  message: 'sources: at least one URL in sources or priceSurveySources',
  path: ['sources'],
});

export type BlogPostData = z.infer<typeof blogPostSchema>;
