// Soft-layer baseline for the build guard (count drop, price jump).
//   snapshot source                 null: hard layer only (unchanged behavior)
//   live source outside production  the committed snapshot (tests, CLI-like local runs)
//   live source in production       the live /build-info.json (what is deployed right now),
//                                   merged over the snapshot so it is never weaker:
//                                   priceFrom = { ...snapshot, ...live }, variationCount = live.
// An unreadable or malformed live file falls back to the snapshot with a logged reason code; it
// never fails the build (that would lock deployments whenever the live site misbehaves).
// An invalid BUILD_INFO_URL is a configuration error: the build fails before any request.
// Acceptance: reports/fable-acceptance-dot3.md D11.
import { isProductionBuild } from '../deploy-env.ts';
import { fetchBuildInfo, resolveBuildInfoUrl } from './build-info.ts';
import { baselineFromVariations, type CatalogBaseline } from './guard.ts';
import type { CatalogVariation } from './types.ts';

export interface SoftBaselineOptions {
  env: Record<string, string | undefined>;
  source: 'live' | 'snapshot';
  /** Variations of the committed snapshot (src/data/catalog-snapshot.json). */
  snapshotVariations: CatalogVariation[];
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  log: (line: string) => void;
}

export async function resolveSoftBaseline({ env, source, snapshotVariations, fetchImpl, timeoutMs, log }: SoftBaselineOptions): Promise<CatalogBaseline | null> {
  if (source === 'snapshot') return null;
  const snapshot = baselineFromVariations(snapshotVariations);
  if (!isProductionBuild(env)) return snapshot;

  const url = resolveBuildInfoUrl(env.BUILD_INFO_URL);
  const read = await fetchBuildInfo({ url, fetchImpl, timeoutMs });
  if (!read.ok) {
    log(`[catalog] baseline=snapshot (live build-info: ${read.reason})`);
    return snapshot;
  }
  const live = Object.fromEntries(read.info.models.map((m) => [m.slug, m.priceFrom]));
  log(`[catalog] baseline=build-info (live, built ${read.info.builtAt}, ${read.info.models.length} models, merged over the snapshot)`);
  return { variationCount: read.info.variationCount, priceFrom: { ...snapshot.priceFrom, ...live } };
}
