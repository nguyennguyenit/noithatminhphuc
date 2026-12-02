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
import { CONFIG_FILE, OUTPUT_DIR, SERVER_DIR, STATIC_DIR } from '../helpers/build-output.mjs';
import { startMockPos } from '../helpers/mock-pos-server.mjs';
import { normalizeName } from '../../src/lib/catalog/normalize.ts';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const KEY = 'KEY-CANARY-123';
const recording = JSON.parse(readFileSync(path.join(REPO, 'tests/fixtures/pos/pos-public-variations-2026-12-01.json'), 'utf8'));
const REPO_OUTPUT_CONFIG = path.join(REPO, CONFIG_FILE);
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
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ASTRO_TELEMETRY_DISABLED: '1', ...env },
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
