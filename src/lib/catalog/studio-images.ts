// Studio photos of the public models: the POS photo cut out and set on one shared sand backdrop
// (plans/261208-1823-anh-san-pham-nen-studio/README.md). A model listed here shows these photos
// instead of its POS photos, which carry price labels, phone numbers and mixed backgrounds; a model
// not listed keeps its POS photos. Keys are public model slugs (PublicModel.slug).
//
// Files: public/images/products/<slug>-<n>.webp is 1200 x 1200; <slug>-<n>-<W>.webp is the same
// photo at W x W for each W in STUDIO_IMAGE_WIDTHS below 1200.
import { posImageSrcset } from './pos-image.ts';
import type { PublicModel } from './types.ts';

/** How many studio photos each model has, numbered from 1. */
export const STUDIO_IMAGE_COUNTS: Readonly<Record<string, number>> = {
  'ghe-cnc': 1,
  'ghe-cnc-lo-oval': 1,
  'ghe-la': 1,
  'ghe-kim-cuong': 3,
  'ghe-3-manh': 1,
  'ghe-3-manh-ong-vuong': 1,
  'ghe-sport': 1,
  'ghe-inox-cao-luoi': 1,
  'ghe-inox-cao-vai': 2,
  'ghe-inox-thap-luoi': 1,
  'ghe-lo-xo-cao': 1,
  'ghe-lo-xo-cao-co-tay-tua': 1,
  'ghe-lo-xo-thap': 1,
  'ghe-ban-luoi': 1,
  'ghe-ban-luoi-vuong-chu-thap': 1,
  'ghe-camping': 1,
  'ghe-sat-vai-bo': 1,
  'ghe-bar-90cm': 1,
  'ban-tra-chanh': 2,
  'ban-cnc': 1,
  'ban-cnc-canh-vuong': 1,
  'ban-la': 2,
  'ban-gia-day': 1,
  'ban-da-giac': 1,
  'xe-quay-cafe': 1,
};

/** Widths (px) of each studio photo; the largest is the file without a width suffix. */
export const STUDIO_IMAGE_WIDTHS: readonly number[] = [480, 800, 1200];
const FULL_WIDTH = STUDIO_IMAGE_WIDTHS[STUDIO_IMAGE_WIDTHS.length - 1];
const STUDIO_PATH = /^\/images\/products\/([a-z0-9-]+)-(\d+)\.webp$/;

/** Site paths of a model's studio photos (1200 px), or [] when it has none. */
export function studioImagesFor(slug: string): string[] {
  const count = Object.hasOwn(STUDIO_IMAGE_COUNTS, slug) ? STUDIO_IMAGE_COUNTS[slug] : 0;
  return Array.from({ length: count }, (_, i) => `/images/products/${slug}-${i + 1}.webp`);
}

/** The model with its studio photos in place of its POS photos, when it has any. */
export function withStudioImages(model: PublicModel): PublicModel {
  const studio = studioImagesFor(model.slug);
  return studio.length ? { ...model, images: studio } : model;
}

/** srcset of a studio photo path; undefined when `url` is not one. */
export function studioImageSrcset(url: string | undefined): string | undefined {
  // Only a listed photo: `ban-la-2-480.webp` also fits the pattern but is a width variant.
  const match = url?.match(STUDIO_PATH);
  if (!match || !studioImagesFor(match[1]).includes(url as string)) return undefined;
  const name = `${match[1]}-${match[2]}`;
  return STUDIO_IMAGE_WIDTHS.map((w) => `/images/products/${name}${w === FULL_WIDTH ? '' : `-${w}`}.webp ${w}w`).join(', ');
}

/** srcset of any product photo: resized POS URLs or the studio photo's widths. */
export function productImageSrcset(url: string | undefined): string | undefined {
  return posImageSrcset(url) ?? studioImageSrcset(url);
}
