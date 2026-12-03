#!/usr/bin/env node
// Regenerates src/data/catalog-snapshot.json from a recorded, whitelisted POS read without a key
// and without calling POS: the recorded variations are served by the loopback mock POS and the
// real CLI (`scripts/catalog.mjs snapshot`) reads them with a fake key.
//
//   node tests/fixtures/pos/replay-public-variations.mjs [recording.json] [--out <file>] [--shuffle]
//
// Default recording: tests/fixtures/pos/pos-public-variations-2026-12-01.json (101 variations read
// from POS on 2026-12-01 06:01 +07:00, shop currency VND; no cost/wholesale price, stock, supplier
// or key). Exit code is the CLI's; the run fails when the mock did not see the fake key on every
// request (proof the CLI really read the mock).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOCK_SHOP_ID, startMockPos } from '../../helpers/mock-pos-server.mjs';
import { runCatalogCli } from '../../helpers/spawn-catalog-cli.mjs';

export const DEFAULT_RECORDING = fileURLToPath(new URL('./pos-public-variations-2026-12-01.json', import.meta.url));
export const REPLAY_KEY = 'KEY-REPLAY-NOT-A-REAL-KEY';

/** Serves `recording` on a loopback mock POS and runs `catalog.mjs snapshot --out <out>`. */
export async function replayRecording({ recording = DEFAULT_RECORDING, out, shuffle = false }) {
  const data = JSON.parse(readFileSync(recording, 'utf8'));
  if (String(data.shop?.id) !== MOCK_SHOP_ID) throw new Error(`recording is for shop ${data.shop?.id}, mock serves ${MOCK_SHOP_ID}`);
  if (data.variations.length !== data.total_entries) throw new Error('recording total_entries does not match its variations');
  const rows = shuffle ? [...data.variations].reverse() : data.variations;

  const pos = await startMockPos({ rows, currency: data.shop.currency });
  try {
    const target = path.resolve(out);
    // The baseline is the target itself: compared against when it exists, a first snapshot
    // otherwise (never the repo's default snapshot when writing elsewhere).
    const baselineArgs = existsSync(target) ? ['--baseline', target] : ['--baseline', target, '--first-snapshot'];
    const result = await runCatalogCli(['snapshot', '--out', target, ...baselineArgs, '--fetched-at', new Date(data.readAt).toISOString()], {
      CATALOG_SOURCE: 'live',
      PANCAKE_POS_BASE_URL: pos.baseUrl,
      PANCAKE_POS_SHOP_ID: MOCK_SHOP_ID,
      PANCAKE_POS_SHOP_API_KEY: REPLAY_KEY,
    });
    const keyed = pos.requests.filter((r) => r.query.api_key === REPLAY_KEY).length;
    return { ...result, requests: pos.requests.length, keyed };
  } finally {
    await pos.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const outAt = args.indexOf('--out');
  const out = outAt >= 0 ? args.splice(outAt, 2)[1] : 'src/data/catalog-snapshot.json';
  const shuffleAt = args.indexOf('--shuffle');
  if (shuffleAt >= 0) args.splice(shuffleAt, 1);
  const result = await replayRecording({ recording: args[0], out, shuffle: shuffleAt >= 0 });
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.stderr.write(`replay: mock POS served ${result.requests} request(s) on loopback, ${result.keyed} with the fake key\n`);
  process.exitCode = result.code === 0 && (result.requests === 0 || result.keyed !== result.requests) ? 2 : result.code;
}
