#!/usr/bin/env node
// Refreshes the committed catalog snapshot from the public production files, with no POS key.
//
//   node scripts/catalog-snapshot-from-live.mjs --origin <origin> [--out <snapshot file>] [--summary <file>]
//
// Reads <origin>/catalog-public.json and <origin>/build-info.json, requires
// sha256(catalog body) === build-info.catalogHash, parses the catalog, runs the hard guard layer
// (no baseline), requires every name to be already normalized, then rewrites the snapshot from the
// whitelisted fields (never the downloaded bytes) and the meta file (<out minus .json>.meta.json)
// with fetchedAt = build-info.catalogFetchedAt. The files are written only when `variations` or
// `currency` differ from the existing snapshot; a different totalEntries alone is no change.
// --out defaults to src/data/catalog-snapshot.json. --summary writes a PR description when changed.
// --origin: https://www.noithatminhphuc.com or http on a loopback host (tests); nothing else.
// Prints `changed=true` or `changed=false`. Redirects are never followed.
// Exit codes: 0 ok · 1 live data failed a check (reasons printed) · 2 usage, network or HTTP error.
// Env: SNAPSHOT_FETCH_TIMEOUT_MS (test seam, default 15000). No other env is read; no key is used.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { checkCatalog } from '../src/lib/catalog/guard.ts';
import { normalizeName } from '../src/lib/catalog/normalize.ts';
import { buildSnapshot, parseSnapshot, serializeSnapshot } from '../src/lib/catalog/snapshot.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT = path.join(REPO, 'src/data/catalog-snapshot.json');
const PRODUCTION_ORIGIN = 'https://www.noithatminhphuc.com';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const MAX_BODY_BYTES = 8 * 1024 * 1024;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const PR_NOTE = 'PR này làm đỏ `tests/catalog-snapshot-real.test.mjs` và có thể `tests/dist` (hằng số viết tay 01/12). Người duyệt cập nhật hằng số hoặc đóng PR.';

class Failure extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
const usage = (why) => new Failure(2, `${why}; see the header of scripts/catalog-snapshot-from-live.mjs`);
const fetchFailure = (why) => new Failure(2, why);
const dataFailure = (why) => new Failure(1, why);

function parseArgs(argv) {
  const opts = { out: DEFAULT_OUT };
  const flags = { '--origin': 'origin', '--out': 'out', '--summary': 'summary' };
  for (let i = 0; i < argv.length; i++) {
    if (Object.hasOwn(flags, argv[i]) && argv[i + 1] !== undefined) opts[flags[argv[i]]] = argv[++i];
    else throw usage(`unknown or incomplete option ${JSON.stringify(argv[i])}`);
  }
  if (!opts.origin) throw usage('--origin is required');
  return opts;
}

function checkOrigin(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    throw usage('--origin is not a URL');
  }
  const plain = url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;
  const ok = plain && (url.origin === PRODUCTION_ORIGIN || (url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname)));
  if (!ok) throw usage(`--origin must be ${PRODUCTION_ORIGIN} or an http loopback origin`);
  return url.origin;
}

async function download(origin, pathname, timeoutMs) {
  const url = new URL(pathname, origin);
  let response;
  let bytes;
  try {
    response = await fetch(url, { redirect: 'manual', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
    if (response.status !== 200) throw fetchFailure(`${pathname}: HTTP ${response.status}`);
    bytes = Buffer.from(await response.arrayBuffer());
  } catch (error) {
    if (error instanceof Failure) throw error;
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    throw fetchFailure(`${pathname}: ${timedOut ? `no answer within ${timeoutMs} ms` : 'network error'}`);
  }
  if (bytes.length > MAX_BODY_BYTES) throw fetchFailure(`${pathname}: body too large`);
  return bytes;
}

function parseJsonBody(bytes, pathname) {
  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch {
    throw fetchFailure(`${pathname}: 200 but not JSON`);
  }
}

function writeAtomic(file, text) {
  const tmp = `${file}.tmp-${process.pid}`;
  writeFileSync(tmp, text);
  renameSync(tmp, file);
}

function modelPrices(variations) {
  return new Map(groupCatalog(variations).models.map((m) => [m.slug, m.priceFrom]));
}

function summarize(before, after) {
  const beforeIds = new Set(before.variations.map((v) => v.id));
  const afterIds = new Set(after.variations.map((v) => v.id));
  const added = [...afterIds].filter((id) => !beforeIds.has(id)).length;
  const removed = [...beforeIds].filter((id) => !afterIds.has(id)).length;
  const oldPrices = modelPrices(before.variations);
  const newPrices = modelPrices(after.variations);
  const rows = [...new Set([...oldPrices.keys(), ...newPrices.keys()])].sort()
    .filter((slug) => oldPrices.get(slug) !== newPrices.get(slug))
    .map((slug) => `| ${slug} | ${oldPrices.get(slug) ?? '-'} | ${newPrices.get(slug) ?? '-'} |`);
  return [
    '## Cập nhật snapshot catalog từ bản live',
    '',
    `Variation: thêm ${added}, bớt ${removed} (tổng ${after.variations.length}).`,
    '',
    ...(rows.length ? ['| slug | priceFrom cũ | priceFrom mới |', '| --- | --- | --- |', ...rows] : ['Không slug nào đổi `priceFrom`.']),
    '',
    PR_NOTE,
    '',
  ].join('\n');
}

async function main(argv) {
  const opts = parseArgs(argv);
  const origin = checkOrigin(opts.origin);
  const timeoutMs = Number(process.env.SNAPSHOT_FETCH_TIMEOUT_MS) || 15_000;
  const metaFile = `${opts.out.replace(/\.json$/, '')}.meta.json`;

  const catalogBytes = await download(origin, '/catalog-public.json', timeoutMs);
  const infoBytes = await download(origin, '/build-info.json', timeoutMs);
  parseJsonBody(catalogBytes, '/catalog-public.json');
  const info = parseJsonBody(infoBytes, '/build-info.json');

  if (typeof info?.catalogHash !== 'string' || createHash('sha256').update(catalogBytes).digest('hex') !== info.catalogHash.toLowerCase()) {
    throw dataFailure('catalog-public.json does not match build-info catalogHash');
  }
  if (typeof info.catalogFetchedAt !== 'string' || !ISO_UTC.test(info.catalogFetchedAt) || Number.isNaN(Date.parse(info.catalogFetchedAt))) {
    throw dataFailure('build-info catalogFetchedAt is not an ISO UTC time');
  }

  let live;
  try {
    live = parseSnapshot(catalogBytes.toString('utf8'));
  } catch (error) {
    throw dataFailure(`catalog-public.json is not a valid snapshot: ${error.message}`);
  }
  const verdict = checkCatalog({ variations: live.variations, grouped: groupCatalog(live.variations), baseline: null });
  const problems = verdict.issues.map((i) => `${i.code}: ${i.detail}`);
  for (const v of live.variations) {
    if (normalizeName(v.name) !== v.name) problems.push(`name-not-normalized: ${JSON.stringify(v.name)} (${v.id})`);
  }
  if (problems.length) throw dataFailure(`live catalog failed the checks:\n${problems.map((p) => `  ${p}`).join('\n')}`);

  const next = buildSnapshot(live);
  let current = null;
  if (existsSync(opts.out)) {
    try {
      current = JSON.parse(readFileSync(opts.out, 'utf8'));
    } catch {
      current = null;
    }
  }
  const view = (s) => JSON.stringify({ currency: s?.currency, variations: s?.variations });
  const changed = current === null || view(current) !== view(next);

  if (changed) {
    writeAtomic(opts.out, serializeSnapshot(next));
    writeAtomic(metaFile, `${JSON.stringify({ fetchedAt: info.catalogFetchedAt }, null, 2)}\n`);
    if (opts.summary) {
      writeAtomic(opts.summary, summarize(current?.variations ? { variations: current.variations } : { variations: [] }, next));
    }
  }
  console.log(`changed=${changed}`);
}

main(process.argv.slice(2)).catch((error) => {
  if (error instanceof Failure) {
    console.error(`[snapshot-from-live] ${error.message}`);
    if (error.code === 1) console.log(error.message);
    process.exit(error.code);
  }
  console.error(`[snapshot-from-live] unexpected error: ${error?.name ?? 'Error'}`);
  process.exit(2);
});
