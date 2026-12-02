#!/usr/bin/env node
// Catalog CLI: read the catalog (live Pancake POS or the committed public snapshot), group it into
// public models and run the build guard.
//
//   node scripts/catalog.mjs check [--snapshot <file>] [--baseline <file>] [--first-snapshot]
//   node scripts/catalog.mjs snapshot --out <file> [--baseline <file>] [--first-snapshot] [--fetched-at <iso>]
//   node scripts/catalog.mjs urls [--snapshot <file>]
//
// Exit codes (Fable acceptance A6): 0 ok · 1 guard failure (every violation printed) ·
// 2 configuration, POS fetch or usage error. A program error never exits 0 or 1.
// Baseline (A7): live reads need a baseline (default src/data/catalog-snapshot.json) unless
// --first-snapshot, which is refused when a baseline exists. A snapshot source without
// --baseline runs the hard layer only and says so.
// Env: PANCAKE_POS_SHOP_API_KEY, PANCAKE_POS_SHOP_ID, PANCAKE_POS_BASE_URL, PANCAKE_POS_CURRENCY,
// CATALOG_SOURCE, DEPLOY_ENV / VERCEL_ENV (production switch, src/lib/deploy-env.ts),
// CATALOG_POS_TIMEOUT_MS (test seam). The key is never printed.
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CatalogConfigError, PosFetchError } from '../src/lib/catalog/errors.ts';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { baselineFromVariations, checkCatalog } from '../src/lib/catalog/guard.ts';
import { productPath } from '../src/lib/catalog/public-urls.ts';
import { buildSnapshot, parseSnapshot, serializeSnapshot } from '../src/lib/catalog/snapshot.ts';
import { loadCatalog } from '../src/lib/catalog/source.ts';
import { CATEGORY_ORDER } from '../src/lib/catalog/taxonomy.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SNAPSHOT = path.join(REPO, 'src/data/catalog-snapshot.json');

const FLAGS_WITH_VALUE = { '--snapshot': 'snapshot', '--baseline': 'baseline', '--out': 'out', '--fetched-at': 'fetchedAt' };
const ALLOWED = {
  check: ['snapshot', 'baseline', 'firstSnapshot'],
  snapshot: ['out', 'baseline', 'firstSnapshot', 'fetchedAt'],
  urls: ['snapshot'],
};

const usage = (why) => new CatalogConfigError('usage', `${why}; see the header of scripts/catalog.mjs`);

function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (!command || !Object.hasOwn(ALLOWED, command)) throw usage(`unknown command ${JSON.stringify(command ?? '')}`);
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === '--first-snapshot') opts.firstSnapshot = true;
    else if (Object.hasOwn(FLAGS_WITH_VALUE, arg) && rest[i + 1] !== undefined) opts[FLAGS_WITH_VALUE[arg]] = rest[++i];
    else throw usage(`unknown or incomplete option ${JSON.stringify(arg)}`);
  }
  for (const key of Object.keys(opts)) if (!ALLOWED[command].includes(key)) throw usage(`${command} does not take that option`);
  return { command, opts };
}

const readText = (file) => () => readFileSync(file, 'utf8');

async function load(opts, { forceLive = false } = {}) {
  const env = { ...process.env };
  if (opts.snapshot) env.CATALOG_SOURCE = 'snapshot';
  if (forceLive) env.CATALOG_SOURCE = 'live';
  const timeoutMs = Number(env.CATALOG_POS_TIMEOUT_MS) || undefined;
  return loadCatalog({
    env,
    readFile: readText(opts.snapshot ? path.resolve(opts.snapshot) : DEFAULT_SNAPSHOT),
    log: (line) => console.error(line),
    ...(timeoutMs ? { timeoutMs } : {}),
  });
}

const sameFile = (a, b) => (existsSync(a) && existsSync(b) ? realpathSync(a) === realpathSync(b) : path.resolve(a) === path.resolve(b));

/** Baseline per A6/A7: { baseline, softLayer } or a thrown config error. */
function resolveBaseline(opts, source) {
  const explicit = opts.baseline ? path.resolve(opts.baseline) : null;
  // A snapshot source is read from --snapshot or the default file: never use that file as its own baseline.
  const snapshotRead = source === 'snapshot' ? path.resolve(opts.snapshot ?? DEFAULT_SNAPSHOT) : null;
  if (explicit && snapshotRead && sameFile(explicit, snapshotRead)) {
    throw usage('the baseline must be a different file from the snapshot being checked');
  }
  const candidate = explicit ?? (source === 'live' ? DEFAULT_SNAPSHOT : null);
  if (opts.firstSnapshot) {
    if (candidate && existsSync(candidate)) throw new CatalogConfigError('baseline-missing', '--first-snapshot refused: a baseline already exists');
    return { baseline: null, softLayer: 'soft-layer: skipped (--first-snapshot)' };
  }
  if (!candidate) return { baseline: null, softLayer: `soft-layer: skipped (source=${source})` };
  if (!existsSync(candidate)) throw new CatalogConfigError('baseline-missing', 'baseline snapshot not found; pass --baseline or --first-snapshot');
  const { variations } = parseSnapshot(readFileSync(candidate, 'utf8'));
  return { baseline: baselineFromVariations(variations), softLayer: `soft-layer: checked against ${path.relative(REPO, candidate) || candidate}` };
}

function report(source, catalog, grouped, softLayer, result, { prices }) {
  const perCategory = CATEGORY_ORDER.map((c) => `${c} ${grouped.models.filter((m) => m.category === c).length}`).join(', ');
  const onSale = catalog.variations.filter((v) => !v.isHidden && !v.isLocked && !v.isRemoved).length;
  console.log(`catalog: source=${source} currency=${catalog.currency} variations=${catalog.variations.length} on-sale=${onSale} models=${grouped.models.length} (${perCategory})`);
  console.log(softLayer);
  if (prices) for (const m of grouped.models) console.log(`price ${m.slug} ${m.priceFrom}`);
  for (const issue of result.issues) console.log(`FAIL ${issue.code}: ${issue.detail}`);
  console.log(result.ok ? 'catalog: OK' : `catalog: ${result.issues.length} violation(s)`);
}

async function guarded(opts, { forceLive = false } = {}) {
  const { source, catalog, warning } = await load(opts, { forceLive });
  if (warning) console.error(`[catalog] warning: ${warning}`);
  const { baseline, softLayer } = resolveBaseline(opts, source);
  const grouped = groupCatalog(catalog.variations);
  const result = checkCatalog({ variations: catalog.variations, grouped, baseline });
  report(source, catalog, grouped, softLayer, result, { prices: Boolean(opts.firstSnapshot) });
  return { catalog, grouped, result };
}

async function main(argv) {
  const { command, opts } = parseArgs(argv);
  if (command === 'urls') {
    const { catalog } = await load({ snapshot: opts.snapshot ?? DEFAULT_SNAPSHOT });
    for (const m of groupCatalog(catalog.variations).models) console.log(productPath(m));
    return 0;
  }
  if (command === 'check') return (await guarded(opts)).result.ok ? 0 : 1;

  // snapshot --out: live only; written atomically and only when the guard passes.
  if (!opts.out) throw usage('snapshot needs --out <file>');
  const { catalog, result } = await guarded(opts, { forceLive: true });
  if (!result.ok) return 1;
  const out = path.resolve(opts.out);
  mkdirSync(path.dirname(out), { recursive: true });
  const meta = out.replace(/\.json$/, '') + '.meta.json';
  const fetchedAt = opts.fetchedAt ?? new Date().toISOString();
  writeFileSync(`${out}.tmp`, serializeSnapshot(buildSnapshot(catalog)));
  writeFileSync(`${meta}.tmp`, `${JSON.stringify({ fetchedAt }, null, 2)}\n`);
  renameSync(`${out}.tmp`, out);
  renameSync(`${meta}.tmp`, meta);
  console.log(`catalog: wrote ${path.relative(REPO, out) || out}`);
  return 0;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  if (error instanceof CatalogConfigError || error instanceof PosFetchError) {
    console.error(`catalog: ${error.message}`);
  } else {
    // Unknown errors may quote a request URL; print only their kind.
    console.error(`catalog: unexpected ${error instanceof Error ? error.name : typeof error}`);
  }
  process.exitCode = 2;
}
