// Public URL of each product page: /san-pham/<category>/<slug>/ (plan Q3). The sitemap,
// the pages and the verification suite all derive product URLs from here.
import type { PublicModel } from './types.ts';

export const productPath = (model: Pick<PublicModel, 'category' | 'slug'>): string => `/san-pham/${model.category}/${model.slug}/`;
