// POS images the site must never show: src/data/catalog-image-blocklist.json lists the ones that
// carry another company's watermark, logo, hotline, website or brand stamp, each with its reason.
// The build removes them from the public models (build-catalog.ts), so no page, gallery, product
// card, Product JSON-LD or og:image uses them. A model left without any image shows the site's
// "no image" placeholder; it never borrows another model's image.
//
// An image is matched by its POS image id: the last path segment of the URL without the extension
// (a 40-hex hash). POS serves the same file under several date folders
// (`/2025/3/24/<id>.png` and `/2025/4/18/<id>.png`), so matching the id blocks every copy.
//
// The guard (guard.ts) still runs on the POS data as read, before this filter: a variation must
// have an image in POS, even when the site hides it. /catalog-public.json stays that POS mirror,
// because the weekly snapshot workflow re-runs the guard on it.
//
// The file is checked when this module loads, so a malformed entry fails `astro check`/`astro build`.
import { z } from 'astro/zod';
import raw from '../../data/catalog-image-blocklist.json' with { type: 'json' };
import { POS_IMAGE_PREFIX } from './guard.ts';
import type { PublicModel } from './types.ts';

const IMAGE_ID = /^[0-9a-f]{40}$/u;

/** POS image id of an image URL (last path segment, extension dropped, lower case), or null. */
export function posImageId(url: string): string | null {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return null;
  }
  const id = pathname.slice(pathname.lastIndexOf('/') + 1).replace(/\.[^.]*$/u, '').toLowerCase();
  return IMAGE_ID.test(id) ? id : null;
}

const Entry = z.object({
  imageId: z.string().regex(IMAGE_ID, '40 lower-case hex characters'),
  /** One URL the image was seen at, for the reader; matching uses imageId only. */
  url: z.string().startsWith(POS_IMAGE_PREFIX, `a POS image URL (${POS_IMAGE_PREFIX}...)`),
  /** What makes the image unusable (whose watermark, logo or hotline), one line. */
  reason: z.string().regex(/^\S(?:[^\n]*\S)?$/u, 'one line without surrounding whitespace'),
}).strict();

const Blocklist = z.object({ images: z.array(Entry) }).strict().superRefine((list, ctx) => {
  list.images.forEach((entry, i) => {
    if (posImageId(entry.url) !== entry.imageId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['images', i, 'url'], message: `does not end in the image id ${entry.imageId}` });
    if (list.images.findIndex((e) => e.imageId === entry.imageId) !== i) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['images', i, 'imageId'], message: `${entry.imageId} listed twice` });
  });
});

export type ImageBlocklist = z.infer<typeof Blocklist>;

/** Validates blocklist data; throws one error listing every bad field by its path. */
export function parseImageBlocklist(input: unknown, source = 'src/data/catalog-image-blocklist.json'): ImageBlocklist {
  const result = Blocklist.safeParse(input);
  if (result.success) return result.data;
  const issues = result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);
  throw new Error(`${source} is invalid:\n  ${issues.join('\n  ')}`);
}

/** The image ids of the committed blocklist. */
export const BLOCKED_IMAGE_IDS: ReadonlySet<string> = new Set(parseImageBlocklist(raw).images.map((e) => e.imageId));

export function isBlockedImage(url: string, blocked: ReadonlySet<string> = BLOCKED_IMAGE_IDS): boolean {
  const id = posImageId(url);
  return id !== null && blocked.has(id);
}

/** The models with every blocked image removed (model images and each option's images). */
export function withoutBlockedImages(models: readonly PublicModel[], blocked: ReadonlySet<string> = BLOCKED_IMAGE_IDS): PublicModel[] {
  const keep = (images: readonly string[]) => images.filter((url) => !isBlockedImage(url, blocked));
  return models.map((model) => ({
    ...model,
    images: keep(model.images),
    options: model.options.map((option) => ({ ...option, images: keep(option.images) })),
  }));
}
