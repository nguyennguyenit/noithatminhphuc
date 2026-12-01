// scripts/catalog-snapshot-from-live.mjs against loopback fake servers. Every run is spawned with an
// explicit env that carries a canary POS key: it must never reach a request, stdout, stderr or file.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { buildSnapshot, parseSnapshot, serializeSnapshot } from '../src/lib/catalog/snapshot.ts';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = path.join(REPO, 'scripts/catalog-snapshot-from-live.mjs');
const REAL_SNAPSHOT = path.join(REPO, 'src/data/catalog-snapshot.json');
const REAL_META = path.join(REPO, 'src/data/catalog-snapshot.meta.json');
const KEY = 'KEY-CANARY-123';
const LIVE_TIME = '2026-12-07T01:23:45.678Z';
const OLD_TIME = new Date('2020-01-01T00:00:00Z');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

const original = JSON.parse(readFileSync(REAL_SNAPSHOT, 'utf8'));
const clone = () => structuredClone(original);

// Lowers the cheapest variation of the first model by 1000 so that model's "từ" price changes.
function withPriceChange() {
  const snap = clone();
  const grouped = groupCatalog(parseSnapshot(JSON.stringify(snap)).variations);
  const model = grouped.models[0];
  const target = snap.variations.find((v) => model.variationIds.includes(v.id) && v.retailPrice === model.priceFrom);
  target.retailPrice -= 1000;
  return { snap, slug: model.slug, from: model.priceFrom, to: model.priceFrom - 1000 };
}

let tmp;
let servers;
before(() => {
  tmp = mkdtempSync(path.join(tmpdir(), 'snapshot-from-live-'));
  servers = [];
});
after(async () => {
  await Promise.all(servers.map((s) => new Promise((resolve) => { s.closeAllConnections(); s.close(resolve); })));
  rmSync(tmp, { recursive: true, force: true });
});

// routes: path -> { status, type, body } | { hang: true } | { redirect: url }
async function fakeServer(routes) {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push({ url: req.url, headers: req.headers });
    const route = routes[req.url];
    if (!route) { res.writeHead(404, { 'content-type': 'text/plain' }).end('not found'); return; }
    if (route.hang) return;
    if (route.redirect) { res.writeHead(307, { location: route.redirect }).end(); return; }
    res.writeHead(route.status ?? 200, { 'content-type': route.type ?? 'application/json' }).end(route.body);
  });
  servers.push(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { origin: `http://127.0.0.1:${server.address().port}`, requests };
}

// Serves a catalog body together with a build-info whose catalogHash matches (or is overridden).
function liveRoutes(catalogObject, { hash, raw } = {}) {
  const body = raw ?? JSON.stringify(catalogObject);
  const info = { schemaVersion: 1, builtAt: LIVE_TIME, catalogSource: 'live', catalogFetchedAt: LIVE_TIME, catalogHash: hash ?? sha256(body), variationCount: 1, models: [] };
  return { '/catalog-public.json': { body }, '/build-info.json': { body: JSON.stringify(info) } };
}

let counter = 0;
function workDir() {
  const dir = path.join(tmp, `case-${counter++}`);
  rmSync(dir, { recursive: true, force: true });
  return dir;
}
function prepareOut() {
  const dir = workDir();
  mkdirSync(dir, { recursive: true });
  const out = path.join(dir, 'catalog-snapshot.json');
  const meta = path.join(dir, 'catalog-snapshot.meta.json');
  copyFileSync(REAL_SNAPSHOT, out);
  copyFileSync(REAL_META, meta);
  utimesSync(out, OLD_TIME, OLD_TIME);
  utimesSync(meta, OLD_TIME, OLD_TIME);
  return { dir, out, meta, summary: path.join(dir, 'summary.md') };
}

function run(args, env = {}) {
  const child = spawn(process.execPath, [SCRIPT, ...args], {
    cwd: REPO,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, PANCAKE_POS_SHOP_API_KEY: KEY, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (c) => (stdout += c));
  child.stderr.on('data', (c) => (stderr += c));
  const { promise, resolve } = Promise.withResolvers();
  child.on('close', (code) => resolve({ code, stdout, stderr }));
  return promise;
}

const unchanged = (file) => ({ bytes: readFileSync(file, 'utf8'), mtime: statSync(file).mtimeMs });
function assertUntouched(file, before) {
  assert.equal(readFileSync(file, 'utf8'), before.bytes);
  assert.equal(statSync(file).mtimeMs, before.mtime);
}

// Runs the script against a fake server and enforces the canary rules for everything observable.
async function scenario(routes, { extraArgs = [], env = {}, originOverride } = {}) {
  const server = await fakeServer(routes);
  const files = prepareOut();
  const snapBefore = unchanged(files.out);
  const metaBefore = unchanged(files.meta);
  const result = await run(['--origin', originOverride ?? server.origin, '--out', files.out, '--summary', files.summary, ...extraArgs], env);
  const everything = [result.stdout, result.stderr, JSON.stringify(server.requests), readFileSync(files.out, 'utf8'), readFileSync(files.meta, 'utf8'), existsSync(files.summary) ? readFileSync(files.summary, 'utf8') : ''].join('\n');
  assert.ok(!everything.includes('KEY-CANARY'), 'key canary leaked');
  return { ...result, server, files, snapBefore, metaBefore };
}

describe('catalog-snapshot-from-live', () => {
  it('identical catalog: changed=false, files untouched', async () => {
    const r = await scenario(liveRoutes(null, { raw: readFileSync(REAL_SNAPSHOT, 'utf8') }));
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^changed=false$/m);
    assertUntouched(r.files.out, r.snapBefore);
    assertUntouched(r.files.meta, r.metaBefore);
    assert.deepEqual(r.server.requests.map((q) => q.url).sort(), ['/build-info.json', '/catalog-public.json']);
    assert.ok(!existsSync(r.files.summary));
  });

  it('only totalEntries differs: changed=false, files untouched', async () => {
    const snap = clone();
    snap.totalEntries += 7;
    const r = await scenario(liveRoutes(snap));
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^changed=false$/m);
    assertUntouched(r.files.out, r.snapBefore);
    assertUntouched(r.files.meta, r.metaBefore);
  });

  it('one price differs: changed=true, canonical bytes, live fetchedAt, summary with old -> new', async () => {
    const { snap, slug, from, to } = withPriceChange();
    const r = await scenario(liveRoutes(snap));
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^changed=true$/m);
    assert.equal(readFileSync(r.files.out, 'utf8'), serializeSnapshot(buildSnapshot(parseSnapshot(JSON.stringify(snap)))));
    assert.equal(readFileSync(r.files.meta, 'utf8'), `{\n  "fetchedAt": "${LIVE_TIME}"\n}\n`);
    const summary = readFileSync(r.files.summary, 'utf8');
    assert.ok(summary.includes(slug), 'summary names the slug');
    assert.match(summary, new RegExp(`${slug}[^\\n]*${from}[^\\n]*${to}`));
    assert.match(summary, /thêm 0|0 variation/i);
    assert.ok(summary.includes('PR này làm đỏ `tests/catalog-snapshot-real.test.mjs` và có thể `tests/dist` (hằng số viết tay 01/12). Người duyệt cập nhật hằng số hoặc đóng PR.'));
  });

  it('summary counts added and removed variations', async () => {
    const snap = clone();
    const removed = snap.variations.pop();
    const added = structuredClone(snap.variations[0]);
    added.id = 'zzzzzzzz-0000-4000-8000-000000000001';
    snap.variations.push(added);
    const extra = structuredClone(snap.variations[1]);
    extra.id = 'zzzzzzzz-0000-4000-8000-000000000002';
    snap.variations.push(extra);
    const r = await scenario(liveRoutes(snap));
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^changed=true$/m);
    const summary = readFileSync(r.files.summary, 'utf8');
    assert.match(summary, /thêm 2/);
    assert.match(summary, /bớt 1/);
    assert.ok(removed.id);
  });

  it('unknown keys carrying a canary are dropped by the whitelist', async () => {
    const { snap } = withPriceChange();
    snap.secretNote = 'CANARY-SENSITIVE';
    snap.variations[0].wholesale_price = 'CANARY-SENSITIVE';
    // An extra key inside an existing field object (not added then removed): must not survive.
    const withFields = snap.variations.find((v) => v.fields.length > 0);
    withFields.fields[0].cost = 'CANARY-SENSITIVE';
    const r = await scenario(liveRoutes(snap));
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.ok(!readFileSync(r.files.out, 'utf8').includes('CANARY-SENSITIVE'));
    assert.ok(!readFileSync(r.files.meta, 'utf8').includes('CANARY-SENSITIVE'));
    assert.ok(!r.stdout.includes('CANARY-SENSITIVE'));
  });

  it('supplier token in a name: exit 1, nothing written', async () => {
    const snap = clone();
    snap.variations[0].name += ' - BQ';
    const r = await scenario(liveRoutes(snap));
    assert.equal(r.code, 1, r.stdout + r.stderr);
    assertUntouched(r.files.out, r.snapBefore);
    assertUntouched(r.files.meta, r.metaBefore);
  });

  it('name missing from the model map: exit 1, stdout names it', async () => {
    const snap = clone();
    snap.variations[0].name = 'sản phẩm lạ chưa có trong bảng';
    const r = await scenario(liveRoutes(snap));
    assert.equal(r.code, 1, r.stdout + r.stderr);
    assert.ok(r.stdout.includes('sản phẩm lạ chưa có trong bảng'));
    assertUntouched(r.files.out, r.snapBefore);
    assertUntouched(r.files.meta, r.metaBefore);
  });

  it('hash mismatch: exit 1, nothing written', async () => {
    const { snap } = withPriceChange();
    const r = await scenario(liveRoutes(snap, { hash: 'a'.repeat(64) }));
    assert.equal(r.code, 1, r.stdout + r.stderr);
    assertUntouched(r.files.out, r.snapBefore);
    assertUntouched(r.files.meta, r.metaBefore);
  });

  it('404: exit 2, nothing written', async () => {
    const r = await scenario({});
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assertUntouched(r.files.out, r.snapBefore);
    assertUntouched(r.files.meta, r.metaBefore);
  });

  it('HTML with status 200: exit 2, nothing written', async () => {
    const html = '<!doctype html><title>x</title>';
    const r = await scenario({ '/catalog-public.json': { type: 'text/html', body: html }, '/build-info.json': { type: 'text/html', body: html } });
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assertUntouched(r.files.out, r.snapBefore);
    assertUntouched(r.files.meta, r.metaBefore);
  });

  it('server that never answers: exit 2 within the injected timeout', async () => {
    const started = Date.now();
    const r = await scenario({ '/catalog-public.json': { hang: true }, '/build-info.json': { hang: true } }, { env: { SNAPSHOT_FETCH_TIMEOUT_MS: '400' } });
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.ok(Date.now() - started < 10_000);
    assertUntouched(r.files.out, r.snapBefore);
    assertUntouched(r.files.meta, r.metaBefore);
  });

  it('307: exit 2, the redirect target receives 0 requests', async () => {
    const target = await fakeServer(liveRoutes(withPriceChange().snap));
    const r = await scenario({
      '/catalog-public.json': { redirect: `${target.origin}/catalog-public.json` },
      '/build-info.json': { redirect: `${target.origin}/build-info.json` },
    });
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.equal(target.requests.length, 0);
    assertUntouched(r.files.out, r.snapBefore);
    assertUntouched(r.files.meta, r.metaBefore);
  });

  for (const origin of ['https://evil.test', 'http://evil.test', 'https://www.noithatminhphuc.com.evil.test', 'https://www.noithatminhphuc.com@127.0.0.1:1', 'http://127.0.0.1.evil.test', 'ftp://127.0.0.1']) {
    it(`origin ${origin} is refused: exit 2, 0 requests`, async () => {
      const r = await scenario(liveRoutes(withPriceChange().snap), { originOverride: origin });
      assert.equal(r.code, 2, r.stdout + r.stderr);
      assert.equal(r.server.requests.length, 0);
      assertUntouched(r.files.out, r.snapBefore);
      assertUntouched(r.files.meta, r.metaBefore);
    });
  }

  it('missing or unknown option: exit 2', async () => {
    assert.equal((await run([])).code, 2);
    assert.equal((await run(['--origin', 'http://127.0.0.1:1', '--bogus'])).code, 2);
  });

  it('requests carry no query, cookie or key', async () => {
    const r = await scenario(liveRoutes(clone()));
    for (const q of r.server.requests) {
      assert.ok(!q.url.includes('?'));
      assert.equal(q.headers.cookie, undefined);
      assert.equal(q.headers.authorization, undefined);
    }
  });
});
