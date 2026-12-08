// Responsive sizes of POS product photos (content.pancake.vn, the only image host the CSP allows).
//
// Checked against the live CDN on 2026-12-07: a `s<W>x<H>` path segment placed right after the
// first path segment (https://content.pancake.vn/2-25/s480x960/2025/3/11/<hash>.jpg) returns the
// photo scaled to fit inside W x H with its aspect ratio kept. It never enlarges (an 800 px photo
// asked at s1200x1200 comes back 800 px wide) and keeps the format (JPEG stays JPEG, PNG stays
// PNG); there is no WebP/AVIF variant. Other path shapes (`w480`, `400x400`, `s480x0`, query
// strings like `?w=480`) are not resizes: they 404, 500 or return the original bytes.
//
// The box height is twice the width, so portrait photos up to 1:2 are limited by width and each
// `<W>w` descriptor in srcset is the real width of its candidate. Only when the photo itself is
// narrower than W does the descriptor overstate it; the browser then gets the whole photo, as it
// does without srcset.
import { POS_IMAGE_PREFIX, isPosImageUrl } from './guard.ts';

/** Origin of POS photos, for `preconnect` on pages whose largest paint is a POS photo. */
export const POS_IMAGE_ORIGIN = new URL(POS_IMAGE_PREFIX).origin;

/**
 * Candidate widths (px) offered in srcset: a phone thumbnail up to a full-width photo on a 2.5x
 * phone. A width at or above the photo's own width comes back at the photo's size, re-encoded:
 * about as heavy as the original for JPEG, heavier for a small PNG (measured in
 * plans/reports/261207-cwv-baseline.md).
 */
export const POS_IMAGE_WIDTHS: readonly number[] = [320, 480, 640, 800, 960];

/** `<first segment>/<rest>` of a POS photo URL, or null when the URL has no such shape. */
function splitPosPath(url: string): { head: string; rest: string } | null {
  // Parsed-URL check: one plain POS photo, no comma/whitespace/control character that would split
  // the srcset into a candidate on another host (PR #86 review, R3).
  if (!isPosImageUrl(url)) return null;
  const path = url.slice(POS_IMAGE_PREFIX.length);
  const slash = path.indexOf('/');
  if (slash <= 0 || slash === path.length - 1) return null;
  return { head: path.slice(0, slash), rest: path.slice(slash + 1) };
}

/** URL of the POS photo scaled to at most `width` px wide; null when `url` is not a POS photo. */
export function posImageAtWidth(url: string, width: number): string | null {
  if (!Number.isInteger(width) || width <= 0) throw new RangeError(`width must be a positive integer, got ${width}`);
  const parts = splitPosPath(url);
  if (!parts) return null;
  return `${POS_IMAGE_PREFIX}${parts.head}/s${width}x${width * 2}/${parts.rest}`;
}

/**
 * srcset of a POS photo at each width in `widths`; undefined (no srcset attribute in Astro) when
 * `url` is not a POS photo, so the image keeps its plain src.
 */
export function posImageSrcset(url: string | undefined, widths: readonly number[] = POS_IMAGE_WIDTHS): string | undefined {
  if (!url || !widths.length) return undefined;
  const candidates = widths.map((w) => {
    const resized = posImageAtWidth(url, w);
    return resized && `${resized} ${w}w`;
  });
  return candidates.every(Boolean) ? candidates.join(', ') : undefined;
}
