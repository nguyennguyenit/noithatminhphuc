// /llms.txt (llmstxt.org): a Markdown summary of the site for language models, prerendered at
// build time from the same data the pages use, so it cannot drift from them:
// - categories: the catalog categories that have models (an empty one is noindex), plus the
//   ghế xếp cafe landing while it lists models; the hub /san-pham/;
// - advice: the shop-type guide, and the blog with every published post (a draft never: the
//   posts are getPublishedPosts()'s), src/lib/seo/llms-advice-section.ts;
// - policy: each policy page and its claims, quoted from src/data/shop-policy.json;
// - workshops and contact: src/config/site.ts.
// No prices, nothing the pages do not already say. Served as a static file
// (dist/llms.txt); no _redirects rule matches it (tests/dist/dist-llms.test.mjs).
import type { APIRoute } from 'astro';
import { contact, siteSummary, workshopAddress, workshops } from '../config/site.ts';
import { getPublishedPosts } from '../lib/blog/load-posts.ts';
import { getBuiltCatalog } from '../lib/catalog/build-catalog.ts';
import { FOLDING_CHAIR_NAME, FOLDING_CHAIR_PATH, foldingChairModels } from '../lib/catalog/folding-chairs.ts';
import { HUB_NAME } from '../lib/catalog/taxonomy.ts';
import { NAV_CATEGORIES } from '../lib/navigation.ts';
import { BRAND_NAME } from '../lib/seo/json-ld.ts';
import { llmsAdviceSection } from '../lib/seo/llms-advice-section.ts';
import { canonicalUrl } from '../lib/seo/site-url.ts';
import { policyHref, policyPage, policyTopics } from '../lib/shop-policy/shop-policy.ts';

export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
  const origin = String(site);
  const url = (path: string) => canonicalUrl(origin, path);
  const [{ models, byCategory }, posts] = await Promise.all([getBuiltCatalog(), getPublishedPosts()]);
  const categories = NAV_CATEGORIES.filter((c) => byCategory[c.slug].length > 0);
  const folding = foldingChairModels(models).length > 0;

  const lines = [
    `# ${BRAND_NAME}`,
    '',
    `> ${siteSummary} Website: ${url('/')}`,
    '',
    '## Danh mục sản phẩm',
    '',
    `- [${HUB_NAME}](${url('/san-pham/')}): tất cả mẫu`,
    ...categories.map((c) => `- [${c.name}](${url(c.href)})`),
    ...(folding ? [`- [${FOLDING_CHAIR_NAME}](${url(FOLDING_CHAIR_PATH)})`] : []),
    '',
    ...llmsAdviceSection(posts.map(({ entry }) => entry.data), url),
    '## Chính sách',
    '',
    ...policyTopics.map((topic) => {
      const page = policyPage(topic);
      return `- [${page.title}](${url(policyHref(topic))}): ${page.items.map((i) => i.text).join(' ')}`;
    }),
    '',
    '## Xưởng',
    '',
    ...workshops.map((w) => `- ${w.name}: ${workshopAddress(w)}. Hotline: ${contact.hotline}. [Google Maps](${w.mapUrl})`),
    '',
    '## Liên hệ',
    '',
    `- [Liên hệ và nhận báo giá](${url('/lien-he/')}): hotline / Zalo ${contact.hotline}, email ${contact.email}`,
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
};
