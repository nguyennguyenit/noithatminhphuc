// The committed catalog snapshot (src/data/catalog-snapshot.json) is the real POS catalog of
// 2026-12-01, replayed from a whitelisted recording through the loopback mock and the real CLI.
// Acceptance: reports/fable-acceptance-dot2.md B19. Constants below are written by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { groupCatalog } from '../src/lib/catalog/group.ts';
import { normalizeName } from '../src/lib/catalog/normalize.ts';
import { projectVariation } from '../src/lib/catalog/projection.ts';
import { buildSnapshot, parseSnapshot, serializeSnapshot } from '../src/lib/catalog/snapshot.ts';
import { DEFAULT_RECORDING, REPLAY_KEY, replayRecording } from './fixtures/pos/replay-public-variations.mjs';

const SNAPSHOT = fileURLToPath(new URL('../src/data/catalog-snapshot.json', import.meta.url));
const META = fileURLToPath(new URL('../src/data/catalog-snapshot.meta.json', import.meta.url));
const FIXTURE = fileURLToPath(new URL('./fixtures/pos/snapshot-fixture.json', import.meta.url));
const RECORDING_SHA256 = '54bc23d69698ec6aa25edfef01d9360e8a042f343b974a44369b7e9defee494a';
const SNAPSHOT_SHA256 = '454428bdb56daee99fc8fda3a5344a5f9bd0f0bc6fcaf96499183cedc5cc8851';

const text = readFileSync(SNAPSHOT, 'utf8');
const snapshot = JSON.parse(text);
const recordingText = readFileSync(DEFAULT_RECORDING, 'utf8');
const recording = JSON.parse(recordingText);
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

// slug -> [category, "từ" price in VND, variations on sale]
const EXPECTED = {
  'ghe-cnc': ['ghe-cafe', 130000, 5],
  'ghe-cnc-lo-oval': ['ghe-cafe', 145000, 2],
  'ghe-la': ['ghe-cafe', 115000, 4],
  'ghe-kim-cuong': ['ghe-cafe', 135000, 3],
  'ghe-1-manh': ['ghe-cafe', 150000, 2],
  'ghe-3-manh': ['ghe-cafe', 155000, 3],
  'ghe-3-manh-ong-vuong': ['ghe-cafe', 150000, 3],
  'ghe-sport': ['ghe-cafe', 185000, 2],
  'ghe-inox-cao-luoi': ['ghe-cafe', 108000, 4],
  'ghe-inox-cao-vai': ['ghe-cafe', 105000, 5],
  'ghe-inox-thap-luoi': ['ghe-cafe', 100000, 4],
  'ghe-inox-lung-thap-vai': ['ghe-cafe', 95000, 3],
  'ghe-lo-xo-cao': ['ghe-cafe', 115000, 4],
  'ghe-lo-xo-cao-co-tay-tua': ['ghe-cafe', 160000, 2],
  'ghe-lo-xo-thap': ['ghe-cafe', 105000, 4],
  'ghe-ban-luoi': ['ghe-cafe', 140000, 4],
  'ghe-ban-luoi-vuong-chu-thap': ['ghe-cafe', 155000, 1],
  'ghe-ban-nem': ['ghe-cafe', 150000, 3],
  'ghe-camping': ['ghe-cafe', 155000, 8],
  'ghe-sat-vai-bo': ['ghe-cafe', 105000, 4],
  'ghe-bar-90cm': ['ghe-cafe', 240000, 1],
  'ban-tra-chanh': ['ban-cafe', 88000, 5],
  'ban-cnc': ['ban-cafe', 115000, 4],
  'ban-cnc-canh-vuong': ['ban-cafe', 145000, 6],
  'ban-la': ['ban-cafe', 115000, 5],
  'ban-gia-day': ['ban-cafe', 135000, 4],
  'ban-da-giac': ['ban-cafe', 155000, 2],
  'xe-quay-cafe': ['xe-quay-cafe', 2972000, 2],
  'luoi-ghe-lo-xo-cao': ['phu-kien', 55000, 2],
};

test('source recording is the 2026-12-01 POS read (101 variations, VND, none hidden/locked/removed)', () => {
  assert.equal(sha256(recordingText), RECORDING_SHA256);
  assert.equal(recording.readAt, '2026-12-01T06:01+07:00');
  assert.equal(recording.shop.currency, 'VND');
  assert.equal(recording.variations.length, 101);
  for (const flag of ['is_hidden', 'is_locked', 'is_removed']) {
    assert.equal(recording.variations.filter((v) => v[flag]).length, 0, flag);
  }
});

test('snapshot is byte-identical to the library projection of the recording, with its read time in meta', () => {
  assert.equal(sha256(text), SNAPSHOT_SHA256);
  const variations = recording.variations.map((raw) => projectVariation(raw, { currencyDivisor: 1 }));
  assert.equal(serializeSnapshot(buildSnapshot({ currency: 'VND', totalEntries: 101, variations })), text);
  assert.deepEqual(JSON.parse(readFileSync(META, 'utf8')), { fetchedAt: '2026-11-30T23:01:00.000Z' });
});

test('snapshot holds only the public whitelist: no cost/wholesale price, stock, supplier, display id', () => {
  assert.deepEqual(Object.keys(snapshot).sort(), ['currency', 'schemaVersion', 'totalEntries', 'variations']);
  assert.equal(snapshot.currency, 'VND');
  assert.equal(snapshot.totalEntries, 101);
  assert.equal(snapshot.variations.length, 101);
  assert.equal(new Set(snapshot.variations.map((v) => v.id)).size, 101);
  for (const v of snapshot.variations) {
    assert.deepEqual(Object.keys(v).sort(), ['fields', 'id', 'images', 'name', 'retailPrice'], v.id);
    assert.equal(v.id.length, 36, v.id);
    assert.ok(Number.isInteger(v.retailPrice) && v.retailPrice >= 10_000, v.id);
    assert.ok(v.images.length >= 1, v.id);
    for (const img of v.images) assert.ok(img.startsWith('https://content.pancake.vn/'), img);
    assert.equal(normalizeName(v.name), v.name);
    assert.doesNotMatch(v.name, /\b(BQ|BTD|HL|PAK)\b|Sao chép|caming/i);
  }
  const displayIds = recording.variations.map((v) => v.display_id);
  assert.equal(displayIds.filter((d) => typeof d === 'string' && d.trim()).length, 101, 'positive control: every POS variation has a display_id');
  for (const d of displayIds) assert.ok(!text.includes(d), `display_id ${d} leaked`);
});

test('snapshot is real data, not the test fixture', () => {
  assert.doesNotMatch(text, /"fx-|\/fixture\//);
  assert.equal(JSON.parse(readFileSync(FIXTURE, 'utf8')).variations.filter((v) => v.id.startsWith('fx-')).length, 101, 'positive control');
});

test('snapshot groups into the 29 pinned models, 21/6/1/1, with the hand-written prices', () => {
  const { models, unmapped } = groupCatalog(parseSnapshot(text).variations);
  assert.deepEqual(unmapped, []);
  assert.deepEqual(
    Object.fromEntries(models.map((m) => [m.slug, [m.category, m.priceFrom, m.variationIds.length]])),
    EXPECTED,
  );
});

test('the real CLI replaying the recording through the mock writes the same bytes, in any POS order', async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'catalog-replay-'));
  try {
    for (const shuffle of [false, true]) {
      const out = path.join(tmp, `snapshot-${shuffle}.json`);
      const run = await replayRecording({ out, shuffle });
      assert.equal(run.code, 0, run.stdout + run.stderr);
      assert.equal(run.requests, 3);
      assert.equal(run.keyed, 3, 'mock saw the fake key on every request');
      const written = readFileSync(out, 'utf8');
      assert.equal(written, text);
      const meta = readFileSync(out.replace(/\.json$/, '.meta.json'), 'utf8');
      for (const surface of [run.stdout, run.stderr, written, meta]) assert.ok(!surface.includes(REPLAY_KEY));
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
