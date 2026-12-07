// Models that had a public page and no longer do (gone from POS, or their slug changed in
// model-map.ts). A model leaves MODEL_MAP only by moving here, with what its old URL does:
// - `redirectTo`: a live page (a category page, or the product page of the model that replaces
//   it). The old URL, with and without its trailing slash, then needs a 301 to it in
//   public/_redirects (Cloudflare) and vercel.json; tests/catalog-lifecycle.test.mjs checks both.
// - `redirectTo: null`: no page fits, the old URL answers 404.
// A production build compares the models on the live site (/build-info.json) with the catalog it
// builds: a live slug that is neither in MODEL_MAP nor here fails the guard (`model-removed`), so
// a URL never disappears without a decision.
import type { CategorySlug } from './types.ts';

export interface RetiredModel {
  slug: string;
  /** Category of the old URL /san-pham/<category>/<slug>/. */
  category: CategorySlug;
  /** Where the old URL 301s to (a page path ending in "/"), or null for a 404. */
  redirectTo: string | null;
}

export const RETIRED_MODELS: RetiredModel[] = [];
