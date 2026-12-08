// Options for fc.assert in tests/props: a seed that is printed with the test (so a red CI run can be
// replayed) and FC_SEED to replay it: `FC_SEED=<seed> node --test tests/props/<file>.test.mjs`.
// The property's `examples` (counterexamples from git history) run first, then numRuns generated cases.

/**
 * @param {import('node:test').TestContext} t  the running test: the seed is reported through it
 * @param {object} [extra]  more fc.assert parameters (examples, numRuns, ...)
 */
export function propertyOptions(t, extra = {}) {
  const fromEnv = process.env.FC_SEED;
  if (fromEnv !== undefined && !/^-?\d+$/.test(fromEnv)) throw new Error(`FC_SEED must be an integer, got ${JSON.stringify(fromEnv)}`);
  const seed = fromEnv !== undefined ? Number(fromEnv) : Date.now() ^ (Math.random() * 0x100000000);
  t.diagnostic(`FC_SEED=${seed}`);
  return { seed, numRuns: 200, ...extra };
}
