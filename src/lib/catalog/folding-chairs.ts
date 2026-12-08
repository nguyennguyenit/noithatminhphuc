// Ghế xếp landing. POS has no field named "ghế xếp". The only folding-chair subgroup in the
// taxonomy is ghe-cafe / camping: model ghe-camping, aliases "ghế camping", "ghế camping màu sáng"
// and "ghế camping size l" (src/lib/catalog/model-map.ts). A model is included only when both
// catalog fields match. A title that merely contains "xếp" is not a folding chair.
import type { CategorySlug, PublicModel } from './types.ts';

export const FOLDING_CHAIR_PATH = '/san-pham/ghe-xep/';
/** Name of the landing (title, H1, breadcrumb, link from ghế cafe): carries the "ghế xếp cafe" keyword. */
export const FOLDING_CHAIR_NAME = 'Ghế xếp cafe';

export const FOLDING_CHAIR_SUBGROUPS: readonly { category: CategorySlug; subgroup: string }[] = [
  { category: 'ghe-cafe', subgroup: 'camping' },
];

export function isFoldingChair(model: Pick<PublicModel, 'category' | 'subgroup'>): boolean {
  return FOLDING_CHAIR_SUBGROUPS.some((group) => group.category === model.category && group.subgroup === model.subgroup);
}

/** Models the ghế xếp page lists. Empty means the page stays noindex, like an empty category. */
export function foldingChairModels<T extends Pick<PublicModel, 'category' | 'subgroup'>>(models: readonly T[]): T[] {
  return models.filter(isFoldingChair);
}
