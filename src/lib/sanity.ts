import { createClient } from '@sanity/client';
import imageUrlBuilder from '@sanity/image-url';
import type { SanityImageSource } from '@sanity/image-url/lib/types/types';

// Sanity client configuration
export const sanityClient = createClient({
  projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID || 'placeholder',
  dataset: import.meta.env.PUBLIC_SANITY_DATASET || 'production',
  useCdn: true,
  apiVersion: '2024-01-01',
});

// Image URL builder
const builder = imageUrlBuilder(sanityClient);

// Base image URL builder with auto format (WebP) and quality optimization
export function urlFor(source: SanityImageSource) {
  return builder.image(source).auto('format').quality(80);
}

// Optimized image URL for thumbnails
export function urlForThumb(source: SanityImageSource) {
  return builder.image(source).auto('format').quality(75).width(400);
}

// Optimized image URL for large images
export function urlForLarge(source: SanityImageSource) {
  return builder.image(source).auto('format').quality(85).width(1200);
}

// Helper to fetch data from Sanity
export async function sanityFetch<T>(query: string, params = {}): Promise<T> {
  return sanityClient.fetch<T>(query, params);
}
