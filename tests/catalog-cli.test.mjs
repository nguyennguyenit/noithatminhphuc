// scripts/catalog.mjs end to end against a loopback POS mock.
// Acceptance: reports/fable-acceptance-dot1.md A5 (key on every exit path), A6 (exit codes),
// A7 (baseline), plus C3 (base URL), C4 (positive key control), C7 (snapshot output).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMockPos } from './helpers/mock-pos-server.mjs';
import { runCatalogCli } from './helpers/spawn-catalog-cli.mjs';

const KEY = 'KEY-CANARY-123';
const SNAPSHOT_FIXTURE = fileURLToPath(new URL('./fixtures/pos/snapshot-fixture.json', import.meta.url));
const tmp = mkdtempSync(path.join(tmpdir(), 'catalog-cli-'));
test.after(() => rmSync(tmp, { recursive: true, force: true }));

const live = (mock, extra = {}) => ({ CATALOG_SOURCE: 'live', PANCAKE_POS_SHOP_API_KEY: KEY, PANCAKE_POS_BASE_URL: mock.baseUrl, CATALOG_POS_TIMEOUT_MS: '200', ...extra });
const noKey = (run, label) => {
  assert.ok(!run.stdout.includes(KEY), `${label}: key in stdout`);
  assert.ok(!run.stderr.includes(KEY), `${label}: key in stderr`);
};

async function withMock(options, fn) {
  const mock = await startMockPos(options);
  try {
    return await fn(mock);
  } finally {
    await mock.close();
  }
}

function editedSnapshot(name, edit) {
  const snap = JSON.parse(readFileSync(SNAPSHOT_FIXTURE, 'utf8'));
  edit(snap);
  const file = path.join(tmp, name);
  writeFileSync(file, `${JSON.stringify(snap, null, 2)}\n`);
  return file;
}

// ---- A7: snapshot source -------------------------------------------------
test('A7: snapshot without --baseline -> hard layer only, soft layer reported as skipped, exit 0', async () => {
  const run = await runCatalogCli(['check', '--snapshot', SNAPSHOT_FIXTURE]);
  assert.equal(run.code, 0, run.stderr);
  assert.match(run.stdout, /soft-layer: skipped \(source=snapshot\)/);
  assert.match(run.stdout, /models=29/);
});

test('A7: snapshot vs a different --baseline runs the soft layer (+50% price -> exit 1 price-jump)', async () => {
  const raised = editedSnapshot('raised.json', (s) => {
    for (const v of s.variations) if (v.name === 'ghế sport') v.retailPrice = Math.round(v.retailPrice * 1.5);
  });
  const run = await runCatalogCli(['check', '--snapshot', raised, '--baseline', SNAPSHOT_FIXTURE]);
  assert.equal(run.code, 1);
  assert.match(run.stdout, /FAIL price-jump: ghe-sport/);
});

test('A7: --snapshot and --baseline on the same file -> exit 2', async () => {
  const run = await runCatalogCli(['check', '--snapshot', SNAPSHOT_FIXTURE, '--baseline', SNAPSHOT_FIXTURE]);
  assert.equal(run.code, 2);
});

test('A6: exit 1 lists every violation, not only the first', async () => {
  const broken = editedSnapshot('broken.json', (s) => {
    s.variations.push({ ...s.variations[0], id: 'fx-zz-stranger', name: 'ghế mới toanh' });
    for (const v of s.variations) if (v.name === 'lưới ghế lò xo cao') v.retailPrice = 9000;
  });
  const run = await runCatalogCli(['check', '--snapshot', broken]);
  assert.equal(run.code, 1);
  assert.match(run.stdout, /FAIL unmapped: "ghế mới toanh"/);
  assert.match(run.stdout, /FAIL price-too-low: luoi-ghe-lo-xo-cao/);
});

test('A6: unknown command or flag -> exit 2', async () => {
  assert.equal((await runCatalogCli(['explode'])).code, 2);
  assert.equal((await runCatalogCli(['check', '--snapshot', SNAPSHOT_FIXTURE, '--force'])).code, 2);
  assert.equal((await runCatalogCli([])).code, 2);
});

// ---- live source ---------------------------------------------------------
test('C4/A5: live run with a baseline -> exit 0, the mock received the key, the key is never printed', async () => {
  await withMock({}, async (mock) => {
    const run = await runCatalogCli(['check', '--baseline', SNAPSHOT_FIXTURE], live(mock));
    assert.equal(run.code, 0, run.stdout + run.stderr);
    assert.match(run.stdout, /source=live/);
    assert.match(run.stdout, /soft-layer: checked/);
    assert.ok(mock.requests.some((r) => r.query.api_key === KEY), 'positive control: key reached the mock');
    noKey(run, 'success');
  });
});

test('A6/A5: guard failures exit 1 and name the offenders; key never printed', async () => {
  const cases = { empty: /FAIL empty/, 'missing-price': /FAIL missing-field: .*retail_price/, stranger: /FAIL unmapped: "ghế mới toanh"/ };
  for (const [mode, pattern] of Object.entries(cases)) {
    await withMock({ mode }, async (mock) => {
      const run = await runCatalogCli(['check', '--baseline', SNAPSHOT_FIXTURE], live(mock));
      assert.equal(run.code, 1, `${mode}: ${run.stdout}${run.stderr}`);
      assert.match(run.stdout, pattern);
      noKey(run, mode);
    });
  }
});

test('A5: POS failures exit 2 without printing the key (500, timeout, redirect, non-JSON, blocked key)', async () => {
  for (const mode of ['error500', 'hang', 'redirect', 'nonjson', 'key-blocked']) {
    await withMock({ mode }, async (mock) => {
      const run = await runCatalogCli(['check', '--baseline', SNAPSHOT_FIXTURE], live(mock));
      assert.equal(run.code, 2, `${mode}: ${run.stdout}${run.stderr}`);
      noKey(run, mode);
    });
  }
});

test('A6: live without a baseline -> 2; --first-snapshot without a baseline -> 0; --first-snapshot with an existing baseline -> 2', async () => {
  await withMock({}, async (mock) => {
    const missing = path.join(tmp, 'no-such-baseline.json');
    assert.equal((await runCatalogCli(['check', '--baseline', missing], live(mock))).code, 2);
    const first = await runCatalogCli(['check', '--first-snapshot', '--baseline', missing], live(mock));
    assert.equal(first.code, 0, first.stdout + first.stderr);
    assert.match(first.stdout, /soft-layer: skipped \(--first-snapshot\)/);
    assert.match(first.stdout, /price xe-quay-cafe 2972000/);
    assert.equal((await runCatalogCli(['check', '--first-snapshot', '--baseline', SNAPSHOT_FIXTURE], live(mock))).code, 2);
  });
});

test('A6: a production build source without the key is a config error (exit 2), for DEPLOY_ENV and VERCEL_ENV', async () => {
  for (const env of [{ VERCEL_ENV: 'production' }, { DEPLOY_ENV: 'production' }]) {
    const run = await runCatalogCli(['check'], env);
    assert.equal(run.code, 2, JSON.stringify(env));
    assert.match(run.stderr, /PANCAKE_POS_SHOP_API_KEY is required/, JSON.stringify(env));
  }
});

test('neither DEPLOY_ENV nor VERCEL_ENV production: the CLI checks the committed snapshot without a key', async () => {
  for (const env of [{}, { VERCEL_ENV: 'preview' }, { DEPLOY_ENV: 'preview' }]) {
    const run = await runCatalogCli(['check'], env);
    assert.equal(run.code, 0, `${JSON.stringify(env)}: ${run.stdout}${run.stderr}`);
    assert.match(run.stdout, /source=snapshot/, JSON.stringify(env));
  }
});

test('C3: a non-loopback base URL that reaches the mock -> exit 2 pos-base-url, mock gets 0 requests', async () => {
  await withMock({}, async (mock) => {
    const env = live(mock, { PANCAKE_POS_BASE_URL: `http://0.0.0.0:${mock.port}/api/v1` });
    const run = await runCatalogCli(['check', '--baseline', SNAPSHOT_FIXTURE], env, { allowNonLoopbackBase: true });
    assert.equal(run.code, 2);
    assert.match(run.stderr, /pos-base-url/);
    assert.equal(mock.requests.length, 0);
    noKey(run, 'base url');
  });
});

// ---- snapshot --out ------------------------------------------------------
test('C7/A6: snapshot --out writes a public, byte-stable snapshot plus meta; failures never write', async () => {
  const out = path.join(tmp, 'catalog-snapshot.json');
  const meta = path.join(tmp, 'catalog-snapshot.meta.json');
  await withMock({ mode: 'shuffled' }, async (mock) => {
    const a = await runCatalogCli(['snapshot', '--out', out, '--first-snapshot', '--baseline', path.join(tmp, 'no-baseline.json'), '--fetched-at', '2026-12-01T00:00:00Z'], live(mock));
    assert.equal(a.code, 0, a.stdout + a.stderr);
    const first = readFileSync(out, 'utf8');
    const b = await runCatalogCli(['snapshot', '--out', out, '--baseline', SNAPSHOT_FIXTURE, '--fetched-at', '2026-12-02T00:00:00Z'], live(mock));
    assert.equal(b.code, 0, b.stdout + b.stderr);
    assert.equal(readFileSync(out, 'utf8'), first, 'byte-stable across shuffled reads and clocks');
    assert.equal(JSON.parse(readFileSync(meta, 'utf8')).fetchedAt, '2026-12-02T00:00:00Z');
    assert.equal(first, readFileSync(SNAPSHOT_FIXTURE, 'utf8'));
    for (const text of [first, readFileSync(meta, 'utf8')]) {
      assert.doesNotMatch(text, /KEY-CANARY|CANARY-SENSITIVE|\b(BQ|BTD|HL|PAK)\b|Sao chép/);
    }
    assert.ok(mock.requests.some((r) => r.query.api_key === KEY));
  });

  await withMock({ mode: 'hidden-extra' }, async (mock) => {
    const hiddenOut = path.join(tmp, 'hidden.json');
    const run = await runCatalogCli(['snapshot', '--out', hiddenOut, '--baseline', SNAPSHOT_FIXTURE, '--fetched-at', '2026-12-01T00:00:00Z'], live(mock));
    assert.equal(run.code, 0, run.stdout + run.stderr);
    assert.doesNotMatch(readFileSync(hiddenOut, 'utf8'), /fx-hidden|ẩn bí mật/);
  });

  const before = readFileSync(out, 'utf8');
  await withMock({ mode: 'stranger' }, async (mock) => {
    const run = await runCatalogCli(['snapshot', '--out', out, '--baseline', SNAPSHOT_FIXTURE], live(mock));
    assert.equal(run.code, 1);
  });
  await withMock({ mode: 'error500' }, async (mock) => {
    const run = await runCatalogCli(['snapshot', '--out', out, '--baseline', SNAPSHOT_FIXTURE], live(mock));
    assert.equal(run.code, 2);
  });
  assert.equal(readFileSync(out, 'utf8'), before, 'a failed run never overwrites the snapshot');
  const fresh = path.join(tmp, 'never.json');
  await withMock({ mode: 'empty' }, async (mock) => {
    assert.equal((await runCatalogCli(['snapshot', '--out', fresh, '--first-snapshot', '--baseline', path.join(tmp, 'no-baseline.json')], live(mock))).code, 1);
  });
  assert.equal(existsSync(fresh), false);
});

test('urls lists one /san-pham/<category>/<slug>/ per model from a snapshot', async () => {
  const run = await runCatalogCli(['urls', '--snapshot', SNAPSHOT_FIXTURE]);
  assert.equal(run.code, 0, run.stderr);
  const urls = run.stdout.trim().split('\n');
  assert.equal(urls.length, 29);
  assert.ok(urls.includes('/san-pham/ghe-cafe/ghe-camping/'));
  assert.ok(urls.includes('/san-pham/xe-quay-cafe/xe-quay-cafe/'));
});
