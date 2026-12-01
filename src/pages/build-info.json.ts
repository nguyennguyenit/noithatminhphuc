// /build-info.json: what this deployment's catalog was built from (src/lib/catalog/build-info.ts).
// Read back from the live site as the production soft-layer baseline and by the freshness cron.
// Prerendered at build time.
import type { APIRoute } from 'astro';
import { getBuiltCatalog } from '../lib/catalog/build-catalog.ts';

export const prerender = true;

export const GET: APIRoute = async () => {
  const { buildInfo } = await getBuiltCatalog();
  return new Response(`${JSON.stringify(buildInfo, null, 2)}\n`, { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
