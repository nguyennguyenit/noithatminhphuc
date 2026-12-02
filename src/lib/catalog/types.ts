// Shared catalog types. The catalog is read from Pancake POS at build time (or from the
// committed public snapshot) and grouped into public "models": one page per model.

import type { OUTDOOR_CATEGORY_SLUG } from './taxonomy.ts';

/** A POS variation reduced to the whitelisted fields the site may use. */
export interface CatalogVariation {
  id: string;
  productId: string | null;
  /** Product name as POS returns it (`product.name`), supplier tokens included. */
  name: string;
  /** Retail price in whole VND; null when POS sent no usable number (the guard rejects it). */
  retailPrice: number | null;
  fields: CatalogField[];
  images: string[];
  isHidden: boolean;
  isLocked: boolean;
  isRemoved: boolean;
  /** Raw status flags whose value was neither boolean, 0/1 nor null (the guard fails on them). */
  badFields: string[];
}

export interface CatalogField {
  name: string;
  value: string;
}

/** Variations fetched from POS together with the count POS reported. */
export interface FetchedCatalog {
  currency: string;
  totalEntries: number;
  variations: CatalogVariation[];
}

export type CategorySlug = 'ghe-cafe' | 'ban-cafe' | 'xe-quay-cafe' | 'phu-kien' | typeof OUTDOOR_CATEGORY_SLUG;

export interface ModelOption {
  label: string;
  priceFrom: number;
  images: string[];
}

/** One public product page: a model grouped from one or more POS variations. */
export interface PublicModel {
  slug: string;
  title: string;
  category: CategorySlug;
  subgroup: string;
  priceFrom: number;
  options: ModelOption[];
  images: string[];
  variationIds: string[];
}

export interface GroupedCatalog {
  models: PublicModel[];
  /** On-sale variations whose normalized name matches no model alias. */
  unmapped: CatalogVariation[];
}
