// Property of every redirect-following path in the repo (scripts/lib/follow-same-origin.mjs behind
// scripts/measure-price-to-live.mjs and the verify skill's resolvePath): for any redirect chain, the
// final URL has the origin of the first URL; a chain that leaves it is the error `cross-origin`, and
// the other origin never receives a request.
//
// One test per bug class, each driving the real consumer (not the helper), so the same file runs on
// the commits before the fixes:
// - measure-price-to-live followed redirects anywhere and reported another site's price as a PASS
//   (fixed in be91c7e);
// - resolvePath requested the other origin and counted its answer as an internal link (fc40f60).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import { BASE_URL } from '../../.cursor/skills/verify-noithatminhphuc/lib/config.mjs';
import { resolvePath } from '../../.cursor/skills/verify-noithatminhphuc/lib/links.mjs';
import { propertyOptions } from '../helpers/fast-check-options.mjs';

// A chain is the list of redirects after the first URL. Each hop names where the redirect points
// (`cross`: the other origin) and whether Location is relative (only possible when the target is
// the origin that answers the redirect).
const arbChain = fc.array(
  fc.record({ cross: fc.boolean(), status: fc.constantFrom(301, 302, 303, 307, 308), relative: fc.boolean() }),
  { maxLength: 5 },
);
// The counterexample of be91c7e and fc40f60: one 302 to another origin.
const OFF_ORIGIN_302 = [{ cross: true, status: 302, relative: false }];

/** Origin answering request i of the chain (request 0 is the first URL, always on `home`). */
const originAt = (chain, i, home, other) => (i === 0 || !chain[i - 1].cross ? home : other);

function locationOf(chain, i, home, other, pathOf) {
  const target = originAt(chain, i + 1, home, other);
  return chain[i].relative && target === originAt(chain, i, home, other) ? pathOf(i + 1) : `${target}${pathOf(i + 1)}`;
}

// ---- scripts/measure-price-to-live.mjs -------------------------------------------------------
const CLI = fileURLToPath(new URL('../../scripts/measure-price-to-live.mjs', import.meta.url));
const REPO = fileURLToPath(new URL('../..', import.meta.url));
const PRICE = 1500000;

async function listen(handler) {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(req.url);
    handler(req, res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    requests,
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((r) => (server.closeAllConnections(), server.close(r))),
  };
}

function measure(url) {
  const child = spawn(process.execPath, [CLI, '--url', url, '--expect-price', String(PRICE), '--t0', 'now', '--interval', '0.1', '--timeout', '0.4'], {
    cwd: REPO,
    env: { PATH: process.env.PATH, HOME: process.env.HOME },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (c) => (stdout += c));
  child.stderr.on('data', (c) => (stderr += c));
  const { promise, resolve } = Promise.withResolvers();
  child.on('close', (code) => {
    let json = null;
    try {
      json = JSON.parse(stdout.trim().split('\n').at(-1));
    } catch {}
    resolve({ code, stdout, stderr, json });
  });
  return promise;
}

test('measure-price-to-live: a chain that leaves the origin of --url is cross-origin, never a PASS', { timeout: 300_000 }, async (t) => {
  // Not an assertion: on a tree without the script the property has nothing to say.
  if (!existsSync(CLI)) throw new Error(`${CLI} does not exist in this tree`);
  let run = 0;
  let chain = [];
  const pathOf = (i) => `/r${run}/${i}`;
  const respond = (req, res) => {
    const m = /^\/r(\d+)\/(\d+)$/.exec(req.url);
    if (!m || Number(m[1]) !== run) return (res.statusCode = 404), res.end();
    const i = Number(m[2]);
    if (i < chain.length) {
      res.statusCode = chain[i].status;
      res.setHeader('location', locationOf(chain, i, home.origin, other.origin, pathOf));
      return res.end();
    }
    res.setHeader('content-type', 'text/html');
    res.end(`<!doctype html><p data-price-from="${PRICE}">Từ ${PRICE} ₫</p>`);
  };
  const home = await listen(respond);
  const other = await listen(respond);
  try {
    await fc.assert(
      fc.asyncProperty(arbChain, async (c) => {
        run++;
        chain = c;
        const otherBefore = other.requests.length;
        const r = await measure(`${home.origin}${pathOf(0)}`);
        const why = `chain ${JSON.stringify(c)}\n${r.stdout}${r.stderr}`;
        if (c.some((h) => h.cross)) {
          assert.equal(other.requests.length, otherBefore, `the other origin was requested: ${why}`);
          assert.equal(r.code, 1, why);
          assert.equal(r.json?.detectedAt, null, why);
          assert.equal(r.json.errors, r.json.polls, why);
          assert.match(r.stderr, /cross-origin/, why);
        } else {
          assert.equal(r.code, 0, why);
          assert.doesNotMatch(r.stderr, /cross-origin/, why);
        }
      }),
      propertyOptions(t, { numRuns: 20, endOnFailure: true, examples: [[OFF_ORIGIN_302]] }),
    );
  } finally {
    await Promise.all([home.close(), other.close()]);
  }
});

// ---- verify skill: resolvePath (lib/links.mjs) -------------------------------------------------
const HOME = new URL(BASE_URL).origin;
const OTHER = 'http://other.example';

test('verify resolvePath: a chain that leaves the dev server origin is cross-origin and never requested', async (t) => {
  await fc.assert(
    fc.asyncProperty(arbChain, fc.constantFrom(200, 404, 500), fc.boolean(), async (chain, finalStatus, endsOn404) => {
      const pathOf = (i) => (i === chain.length && endsOn404 ? '/404' : `/l${i}`);
      const answers = new Map();
      for (let i = 0; i <= chain.length; i++) {
        const url = new URL(pathOf(i), originAt(chain, i, HOME, OTHER)).href;
        answers.set(url, i < chain.length ? { status: chain[i].status, location: locationOf(chain, i, HOME, OTHER, pathOf) } : { status: finalStatus });
      }
      const requested = [];
      const request = {
        get: async (url) => {
          requested.push(url);
          const a = answers.get(new URL(url).href) ?? { status: 404 };
          return { status: () => a.status, headers: () => (a.location ? { location: a.location } : {}) };
        },
      };
      const res = await resolvePath(request, pathOf(0));
      const why = `chain ${JSON.stringify(chain)} -> ${JSON.stringify(res)}`;
      assert.deepEqual(requested.filter((u) => new URL(u).origin !== HOME), [], `the other origin was requested: ${why}`);
      if (chain.some((h) => h.cross)) {
        assert.equal(res.ok, false, why);
        assert.equal(res.error, 'cross-origin', why);
      } else {
        const last = pathOf(chain.length);
        assert.equal(res.error, undefined, why);
        assert.equal(res.finalStatus, finalStatus, why);
        assert.equal(res.finalPath, last, why);
        assert.equal(res.ok, finalStatus === 200 && last !== '/404', why);
      }
    }),
    propertyOptions(t, { examples: [[OFF_ORIGIN_302, 200, false]] }),
  );
});
