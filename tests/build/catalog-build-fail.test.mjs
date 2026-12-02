// Real `astro build` runs proving the catalog guard sits inside the build: POS failures, an
// empty or unknown catalog and a price jump fail it; production never falls back to the
// snapshot; preview never uses the key; keys never reach the output or the log.
// Runs sequentially on a throwaway copy of the working tree (the adapter writes its output,
// tests/helpers/build-output.mjs, under the project root). Acceptance: reports/fable-acceptance-dot2.md B12.
// Run: pnpm test:build
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { BUILD_STAMP_FILE, OUTPUT_DIR, SERVER_DIR, STATIC_DIR } from '../helpers/build-output.mjs';
import { startMockPos } from '../helpers/mock-pos-server.mjs';
import { normalizeName } from '../../src/lib/catalog/normalize.ts';
import { createHash } from 'node:crypto';
import { startLoopback } from '../helpers/loopback-server.mjs';
import { createBuildInfo } from '../../src/lib/catalog/build-info.ts';
import { baselineFromVariations } from '../../src/lib/catalog/guard.ts';
import { parseSnapshot } from '../../src/lib/catalog/snapshot.ts';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const KEY = 'KEY-CANARY-123';
const recording = JSON.parse(readFileSync(path.join(REPO, 'tests/fixtures/pos/pos-public-variations-2026-12-01.json'), 'utf8'));
const REPO_OUTPUT_CONFIG = path.join(REPO, BUILD_STAMP_FILE);
const repoOutputMtime = () => (existsSync(REPO_OUTPUT_CONFIG) ? statSync(REPO_OUTPUT_CONFIG).mtimeMs : null);

let root;
let repoMtimeBefore;
const logs = [];

before(() => {
  repoMtimeBefore = repoOutputMtime();
  root = mkdtempSync(path.join(tmpdir(), 'catalog-build-'));
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: REPO, encoding: 'utf8' }).split('\0').filter(Boolean);
  for (const rel of files) {
    if (!existsSync(path.join(REPO, rel))) continue; // deleted in the working tree
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    cpSync(path.join(REPO, rel), path.join(root, rel));
  }
  symlinkSync(path.join(REPO, 'node_modules'), path.join(root, 'node_modules'), 'dir');
});

after(() => {
  rmSync(root, { recursive: true, force: true });
  assert.equal(repoOutputMtime(), repoMtimeBefore, `the repo's own ${OUTPUT_DIR} was not touched`);
  for (const { label, log } of logs) assert.ok(!log.includes('KEY-CANARY'), `${label}: key in build log`);
});

/** Runs a build in the copy with exactly `env` (nothing inherited from the shell). */
function build(label, env, command = ['node_modules/.bin/astro', 'build']) {
  rmSync(path.join(root, OUTPUT_DIR), { recursive: true, force: true });
  rmSync(path.join(root, 'dist'), { recursive: true, force: true });
  const child = spawn(command[0], command.slice(1), {
    cwd: root,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ASTRO_TELEMETRY_DISABLED: '1', BUILD_INFO_URL: 'http://127.0.0.1:9/build-info.json', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => (log += d));
  child.stderr.on('data', (d) => (log += d));
  const { promise, resolve } = Promise.withResolvers();
  child.on('close', (code) => {
    logs.push({ label, log });
    resolve({ code, log });
  });
  return promise;
}

async function withMock(options, fn) {
  const mock = await startMockPos({ rows: recording.variations, currency: 'VND', ...options });
  try {
    return await fn(mock);
  } finally {
    await mock.close();
  }
}

const live = (mock) => ({ CATALOG_SOURCE: 'live', PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_BASE_URL: mock.baseUrl });
const productPages = () => {
  const dir = path.join(root, STATIC_DIR, 'san-pham');
  return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory())
    .flatMap((c) => readdirSync(path.join(dir, c.name), { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(path.join(dir, c.name, e.name, 'index.html'))).map((e) => `${c.name}/${e.name}`));
};
const grepTree = (dir, needle) => {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name))
    .filter((f) => readFileSync(f).includes(needle));
};

test('a: live POS that answers builds every product page with one listing read (positive control)', async () => {
  await withMock({}, async (mock) => {
    const run = await build('a', live(mock), ['pnpm', 'build']);
    assert.equal(run.code, 0, run.log.slice(-3000));
    assert.equal(productPages().length, 29);
    assert.ok(mock.requests.length > 0 && mock.requests.every((r) => r.query.api_key === KEY), 'mock saw the key');
    assert.equal(mock.requests.length, 3, 'one shop read + two variation pages, not one read per page');
    assert.deepEqual(grepTree(path.join(root, SERVER_DIR), 'products/variations'), [], 'the SSR function bundles no POS client');
  });
});

test('b: production (DEPLOY_ENV or VERCEL_ENV) with POS down fails the build and never falls back to the snapshot', async () => {
  for (const prod of [{ VERCEL_ENV: 'production' }, { DEPLOY_ENV: 'production' }]) {
    await withMock({ mode: 'error500' }, async (mock) => {
      const run = await build(`b ${JSON.stringify(prod)}`, { ...prod, PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_BASE_URL: mock.baseUrl });
      assert.notEqual(run.code, 0, JSON.stringify(prod));
      assert.match(run.log, /POS fetch failed: http-status/, JSON.stringify(prod));
      assert.ok(mock.requests.length > 0, `${JSON.stringify(prod)}: production read live POS`);
    });
  }
});

test('c: an empty POS catalog fails the build', async () => {
  await withMock({ mode: 'empty' }, async (mock) => {
    const run = await build('c', live(mock));
    assert.notEqual(run.code, 0);
    assert.match(run.log, /empty: POS returned no variation on sale/);
  });
});

test('d: an unknown product name fails the build and is named', async () => {
  await withMock({ mode: 'stranger' }, async (mock) => {
    const run = await build('d', live(mock));
    assert.notEqual(run.code, 0);
    assert.match(run.log, /unmapped: "ghế mới toanh"/);
  });
});

test('f: a price jump against the committed snapshot fails the build', async () => {
  const bar = recording.variations.filter((v) => normalizeName(v.product.name) === 'ghế bar 90cm');
  assert.equal(bar.length, 1);
  const rows = recording.variations.map((v) => (bar.includes(v) ? { ...v, retail_price: 400000 } : v));
  await withMock({ rows }, async (mock) => {
    const run = await build('f', live(mock));
    assert.notEqual(run.code, 0);
    assert.match(run.log, /price-jump: ghe-bar-90cm/);
  });
});

test('e: preview never uses the key, keys never reach output or log, and a hostile option label stays inert', async () => {
  const snapshotFile = path.join(root, 'src/data/catalog-snapshot.json');
  const original = readFileSync(snapshotFile, 'utf8');
  const snap = JSON.parse(original);
  const target = snap.variations.find((v) => v.name === 'bàn cnc cạnh vuông' && v.fields.length);
  target.fields[0].value = '</script><script>window.__x=1</script>';
  writeFileSync(snapshotFile, `${JSON.stringify(snap, null, 2)}\n`);
  try {
    await withMock({}, async (mock) => {
      const run = await build('e', { VERCEL_ENV: 'preview', PANCAKE_POS_SHOP_API_KEY: KEY, TELEGRAM_BOT_TOKEN: 'TG-CANARY', PANCAKE_POS_BASE_URL: mock.baseUrl });
      assert.equal(run.code, 0, run.log.slice(-3000));
      assert.equal(mock.requests.length, 0, 'preview builds from the snapshot');
      for (const dir of [OUTPUT_DIR, 'dist']) assert.deepEqual(grepTree(path.join(root, dir), 'CANARY'), [], dir);
      assert.ok(!run.log.includes('CANARY'));

      const page = (p) => readFileSync(path.join(root, STATIC_DIR, 'san-pham', p, 'index.html'), 'utf8');
      const hostile = page('ban-cafe/ban-cnc-canh-vuong');
      const normal = page('ban-cafe/ban-cnc');
      const scripts = (html) => (html.match(/<script/gi) ?? []).length;
      assert.equal(scripts(hostile), scripts(normal));
      assert.ok(!hostile.includes('<script>window.__x'));
      for (const s of parse(hostile).querySelectorAll('script[type="application/ld+json"]')) JSON.parse(s.textContent);
    });
  } finally {
    writeFileSync(snapshotFile, original);
  }
});

// ---- Production builds read the live /build-info.json as the soft-layer baseline and publish
// /catalog-public.json + /build-info.json. Acceptance: reports/fable-acceptance-dot3.md D16.

const SNAPSHOT_SHA256 = '454428bdb56daee99fc8fda3a5344a5f9bd0f0bc6fcaf96499183cedc5cc8851';
const RUNTIME_CANARIES = {
  POS_WEBHOOK_SECRET: 'WH-CANARY-0123456789abcdefghijklmnop',
  CRON_SECRET: 'CRON-CANARY-0123456789abcdefghijklm',
  DEPLOY_HOOK_URL: 'https://hooks.example.test/deploy/prj_CANARY/HOOK-CANARY',
  VERCEL_DEPLOY_HOOK_URL: 'https://api.vercel.com/v1/integrations/deploy/prj_CANARY/HOOK-CANARY',
  TELEGRAM_BOT_TOKEN: 'TG-CANARY',
  TELEGRAM_CHAT_ID: 'CHAT-CANARY',
};
const snapshotText = readFileSync(path.join(REPO, 'src/data/catalog-snapshot.json'), 'utf8');
const snapshotBaseline = baselineFromVariations(parseSnapshot(snapshotText).variations);

/** A valid live build-info equal to the committed snapshot, with optional price overrides. */
const liveBuildInfo = (prices = {}) => createBuildInfo({
  builtAt: new Date('2026-12-01T01:00:00.000Z'),
  catalogSource: 'live',
  catalogFetchedAt: '2026-12-01T00:59:00.000Z',
  publicCatalogText: snapshotText,
  variationCount: snapshotBaseline.variationCount,
  models: Object.entries({ ...snapshotBaseline.priceFrom, ...prices }).map(([slug, priceFrom]) => ({ slug, priceFrom })),
});

/** A production build against a live build-info server; `prod` is the production switch (DEPLOY_ENV or VERCEL_ENV). */
async function productionBuild(label, siteResponse, { rows = recording.variations, prod = { VERCEL_ENV: 'production' } } = {}) {
  const site = await startLoopback(siteResponse);
  try {
    return await withMock({ rows }, async (mock) => {
      const started = Date.now();
      const run = await build(label, {
        ...prod,
        PANCAKE_POS_SHOP_API_KEY: KEY,
        PANCAKE_POS_BASE_URL: mock.baseUrl,
        BUILD_INFO_URL: `${site.origin}/build-info.json`,
        ...RUNTIME_CANARIES,
      });
      return { run, site: site.requests, pos: mock.requests, started, ended: Date.now() };
    });
  } finally {
    await site.close();
  }
}

test('g: production reads the live build-info baseline, publishes both files, leaks no secret', async () => {
  const sensitive = recording.variations.map((v, i) => ({ ...v, wholesale_price: `CANARY-SENSITIVE-W${i}`, last_imported_price: `CANARY-SENSITIVE-C${i}`, remain_quantity: `CANARY-SENSITIVE-Q${i}` }));
  const { run, site, pos, started, ended } = await productionBuild('g', () => ({ status: 200, body: liveBuildInfo() }), { rows: sensitive });
  assert.equal(run.code, 0, run.log.slice(-3000));
  assert.match(run.log, /baseline=build-info/);
  assert.equal(site.length, 1);
  assert.equal(site[0].method, 'GET');
  assert.equal(site[0].path, '/build-info.json');
  assert.equal(site[0].search, '');
  assert.ok(!JSON.stringify(site[0]).includes('KEY-CANARY'));
  assert.ok(pos.length > 0 && pos.every((r) => r.query.api_key === KEY), 'production read POS with the key');
  assert.ok(JSON.stringify(sensitive).includes('CANARY-SENSITIVE'), 'positive control: POS served sensitive fields');

  const out = (rel) => readFileSync(path.join(root, STATIC_DIR, rel));
  const publicCatalog = out('catalog-public.json');
  assert.equal(createHash('sha256').update(publicCatalog).digest('hex'), SNAPSHOT_SHA256, 'same bytes as the committed snapshot');
  const info = JSON.parse(out('build-info.json').toString('utf8'));
  assert.equal(info.catalogSource, 'live');
  assert.equal(info.catalogHash, SNAPSHOT_SHA256);
  const fetchedAt = Date.parse(info.catalogFetchedAt);
  assert.ok(fetchedAt >= started && fetchedAt <= ended, info.catalogFetchedAt);

  for (const dir of [OUTPUT_DIR, 'dist']) assert.deepEqual(grepTree(path.join(root, dir), 'CANARY'), [], dir);
  assert.ok(!run.log.includes('CANARY'), 'no canary in the build log');
  assert.deepEqual(grepTree(path.join(root, SERVER_DIR), 'products/variations'), [], 'functions bundle no POS client');
  assert.ok(grepTree(path.join(root, SERVER_DIR), 'api.telegram.org').length >= 1, 'positive control: the alert code is in a function');
});

test('h: with DEPLOY_ENV=production, a live baseline lower than POS by more than 30% fails the build', async () => {
  const { run, site } = await productionBuild('h', () => ({ status: 200, body: liveBuildInfo({ 'ghe-bar-90cm': 180000 }) }), { prod: { DEPLOY_ENV: 'production' } });
  assert.equal(site.length, 1, 'DEPLOY_ENV=production reads the live build-info');
  assert.notEqual(run.code, 0);
  assert.match(run.log, /price-jump: ghe-bar-90cm from 180000 đ to 240000 đ/);
});

test('i: no live build-info (404) falls back to the snapshot baseline and builds', async () => {
  const { run, site } = await productionBuild('i', () => ({ status: 404, body: 'not found' }));
  assert.equal(run.code, 0, run.log.slice(-3000));
  assert.match(run.log, /baseline=snapshot \(live build-info: http-404\)/);
  assert.equal(site.length, 1);
});
