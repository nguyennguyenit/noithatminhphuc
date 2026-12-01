// /catalog-public.json: the guarded catalog in the committed snapshot format (on-sale variations,
// normalized names, public fields only; src/lib/catalog/snapshot.ts). Read without a key by the
// weekly snapshot workflow (scripts/catalog-snapshot-from-live.mjs). Prerendered at build time.
import type { APIRoute } from 'astro';
import { getBuiltCatalog } from '../lib/catalog/build-catalog.ts';

export const prerender = true;

export const GET: APIRoute = async () => {
  const { publicCatalogText } = await getBuiltCatalog();
  return new Response(publicCatalogText, { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
