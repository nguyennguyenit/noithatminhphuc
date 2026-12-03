// Snapshot/CLI paths from QA review of PR #3 (round 1). Each test is the reviewer's repro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMockPos } from './helpers/mock-pos-server.mjs';
import { copyCatalogCli, runCatalogCli } from './helpers/spawn-catalog-cli.mjs';

const SNAPSHOT_FIXTURE = fileURLToPath(new URL('./fixtures/pos/snapshot-fixture.json', import.meta.url));
const fixtureText = readFileSync(SNAPSHOT_FIXTURE, 'utf8');
const tmp = mkdtempSync(path.join(tmpdir(), 'catalog-review-'));
const copies = [];
test.after(() => {
  rmSync(tmp, { recursive: true, force: true });
  for (const dir of copies) rmSync(dir, { recursive: true, force: true });
});

function writeSnapshot(name, edit) {
  const snap = JSON.parse(fixtureText);
  edit(snap);
  const file = path.join(tmp, name);
  writeFileSync(file, `${JSON.stringify(snap, null, 2)}\n`);
  return file;
}

test('duplicate ids in a snapshot cannot hide a variation drop', async () => {
  // 34 distinct real variations (the cheapest per name, so prices match the baseline),
  // ids repeated to reach 101 rows.
  const padded = writeSnapshot('padded.json', (s) => {
    const cheapest = new Map();
    for (const v of s.variations) if (!cheapest.has(v.name) || v.retailPrice < cheapest.get(v.name).retailPrice) cheapest.set(v.name, v);
    const distinct = [...cheapest.values()];
    assert.equal(distinct.length, 34);
    s.variations = Array.from({ length: 101 }, (_, i) => distinct[i % distinct.length]);
  });
  const run = await runCatalogCli(['check', '--snapshot', padded, '--baseline', SNAPSHOT_FIXTURE]);
  assert.notEqual(run.code, 0, run.stdout);
  assert.doesNotMatch(run.stdout, /catalog: OK/);
  assert.match(run.stderr, /snapshot-invalid: .*duplicate id/);
});

test('blank or non-string image entries in a snapshot do not count as images', async () => {
  for (const junk of ['', null, 42]) {
    const file = writeSnapshot(`images-${String(junk)}.json`, (s) => {
      for (const v of s.variations) v.images = [junk];
    });
    const run = await runCatalogCli(['check', '--snapshot', file]);
    assert.equal(run.code, 1, `images [${JSON.stringify(junk)}]: ${run.stdout}${run.stderr}`);
    assert.match(run.stdout, /FAIL missing-field: .*images/);
  }
});

test('the default snapshot is never compared with itself as baseline', async () => {
  const repo = copyCatalogCli();
  copies.push(repo);
  mkdirSync(path.join(repo, 'src/data'));
  const raised = JSON.parse(fixtureText);
  for (const v of raised.variations) v.retailPrice = Math.round(v.retailPrice * 1.5);
  writeFileSync(path.join(repo, 'src/data/catalog-snapshot.json'), `${JSON.stringify(raised, null, 2)}\n`);

  const self = await runCatalogCli(['check', '--baseline', 'src/data/catalog-snapshot.json'], { CATALOG_SOURCE: 'snapshot' }, { repoDir: repo });
  assert.equal(self.code, 2, self.stdout + self.stderr);
  assert.doesNotMatch(self.stdout, /soft-layer: checked/);

  // Control: the same snapshot against the fixture baseline reports the price jumps.
  const control = await runCatalogCli(['check', '--baseline', SNAPSHOT_FIXTURE], { CATALOG_SOURCE: 'snapshot' }, { repoDir: repo });
  assert.equal(control.code, 1);
  assert.equal(control.stdout.match(/FAIL price-jump/g)?.length, 29);
});

test('snapshot --out creates src/data/ on the first live read (plan phase-04 step A3)', async () => {
  const repo = copyCatalogCli();
  copies.push(repo);
  const mock = await startMockPos();
  try {
    const env = { CATALOG_SOURCE: 'live', PANCAKE_POS_SHOP_API_KEY: 'KEY-CANARY-123', PANCAKE_POS_BASE_URL: mock.baseUrl };
    const run = await runCatalogCli(['snapshot', '--out', 'src/data/catalog-snapshot.json', '--first-snapshot'], env, { repoDir: repo });
    assert.equal(run.code, 0, run.stdout + run.stderr);
    assert.equal(readFileSync(path.join(repo, 'src/data/catalog-snapshot.json'), 'utf8'), fixtureText);
    assert.ok(existsSync(path.join(repo, 'src/data/catalog-snapshot.meta.json')));
  } finally {
    await mock.close();
  }
});
