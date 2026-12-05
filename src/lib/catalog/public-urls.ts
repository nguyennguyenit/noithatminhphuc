// Public URL of each product page: /san-pham/<category>/<slug>/ (plan Q3). The sitemap,
// the pages and the verification suite all derive product URLs from here.
import { supplierFreeSlug } from './normalize.ts';
import type { PublicModel } from './types.ts';

export const productPath = (model: Pick<PublicModel, 'category' | 'slug'>): string =>
  `/san-pham/${supplierFreeSlug(model.category)}/${supplierFreeSlug(model.slug)}/`;
