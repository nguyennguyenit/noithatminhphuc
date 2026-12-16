// scripts/measure-price-to-live.mjs against a loopback fake server (no real site is contacted).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../scripts/measure-price-to-live.mjs', import.meta.url));
const REPO = fileURLToPath(new URL('..', import.meta.url));
const CANARY = 'KEY-CANARY-123';

// Mirrors the real page: own price in <p data-price-from> outside any <a>, related cards inside <a>.
const page = (own, related) => `<!doctype html><html><body><main>
  <h1 class="text-2xl">Tủ giày</h1>
  <p class="text-lg text-charcoal-800" data-price-from="${own}">Từ ${own} ₫</p>
  <section><h2>Sản phẩm liên quan</h2>
    <a href="/san-pham/tu/khac/" class="block"><article><h3>Khác</h3>
      <p class="mt-2 font-bold text-walnut-700" data-price-from="${related}">Từ ${related} ₫</p></article></a>
  </section></main></body></html>`;

async function fakeServer(handler) {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push({ url: req.url, headers: req.headers });
    handler(req, res, requests.length);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    requests,
    base: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((r) => (server.closeAllConnections(), server.close(r))),
  };
}

function run(args) {
  const child = spawn(process.execPath, [CLI, ...args], {
    cwd: REPO,
    env: { PATH: process.env.PATH, HOME: process.env.HOME, PANCAKE_POS_SHOP_API_KEY: CANARY },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (c) => (stdout += c));
  child.stderr.on('data', (c) => (stderr += c));
  const { promise, resolve } = Promise.withResolvers();
  child.on('close', (code) => {
    const lines = stdout.trim().split('\n');
    let json = null;
    try {
      json = JSON.parse(lines.at(-1));
    } catch {}
    resolve({ code, stdout, stderr, lines, json });
  });
  return promise;
}

const noCanary = (r) => assert.ok(!(r.stdout + r.stderr).includes(CANARY));

async function withServer(handler, fn) {
  const s = await fakeServer(handler);
  try {
    await fn(s);
  } finally {
    await s.close();
  }
}

const isPage = (req) => req.url.startsWith('/p');

test('price changes after 3 s: detected with elapsed 2.5–6 s and >= 5 polls', async () => {
  const start = Date.now();
  await withServer(
    (req, res) => {
      if (!isPage(req)) return (res.statusCode = 404), res.end();
      res.setHeader('content-type', 'text/html');
      res.end(page(Date.now() - start >= 3000 ? 1500000 : 1200000, 999));
    },
    async (s) => {
      const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', 'now', '--interval', '0.5', '--timeout', '20']);
      assert.equal(r.code, 0, r.stderr);
      assert.ok(r.json.elapsedSeconds >= 2.5 && r.json.elapsedSeconds <= 6, `elapsed ${r.json.elapsedSeconds}`);
      assert.ok(r.json.polls >= 5);
      assert.equal(r.json.firstPoll, false);
      assert.equal(r.json.expectPrice, 1500000);
      assert.equal(r.json.lastSeenPrice, 1500000);
      assert.equal(r.json.elapsedMinutes, Number((r.json.elapsedSeconds / 60).toFixed(1)));
      assert.match(r.json.detectedAt, /^\d{4}-\d{2}-\d{2}T.*Z$/);
      assert.equal(r.lines.length, 2);
      assert.ok(!/cận trên/.test(r.lines[0]));
      assert.ok(s.requests.filter((q) => isPage(q)).every((q) => q.headers['cache-control'] === 'no-cache'));
      noCanary(r);
      assert.ok(!JSON.stringify(s.requests).includes(CANARY));
    },
  );
});

test('price never changes: exit 1 with the old price as lastSeenPrice', async () => {
  await withServer(
    (req, res) => res.end(page(1200000, 999)),
    async (s) => {
      const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', 'now', '--interval', '0.5', '--timeout', '2']);
      assert.equal(r.code, 1);
      assert.equal(r.json.lastSeenPrice, 1200000);
      assert.equal(r.json.detectedAt, null);
      assert.ok(r.json.polls >= 2);
      noCanary(r);
    },
  );
});

test('already the new price on the first poll: exit 0, firstPoll, stated as an upper bound', async () => {
  await withServer(
    (req, res) => res.end(page(1500000, 999)),
    async (s) => {
      const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', 'now', '--interval', '0.5', '--timeout', '5']);
      assert.equal(r.code, 0, r.stderr);
      assert.equal(r.json.firstPoll, true);
      assert.equal(r.json.polls, 1);
      assert.match(r.lines[0], /chỉ là cận trên/);
    },
  );
});

test('dropped connections and HTTP 500 are counted, then the price is found', async () => {
  await withServer(
    (req, res, n) => {
      if (n <= 2) return req.socket.destroy();
      if (n <= 4) return (res.statusCode = 500), res.end('boom');
      res.end(page(1500000, 999));
    },
    async (s) => {
      const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', 'now', '--interval', '0.2', '--timeout', '20']);
      assert.equal(r.code, 0, r.stderr);
      assert.ok(r.json.errors >= 1);
      assert.equal(r.json.errors, 4);
      assert.equal(r.json.firstPoll, false);
    },
  );
});

test('own price still old while a card inside <a> carries the expected price: no match', async () => {
  await withServer(
    (req, res) => res.end(page(1200000, 1500000)),
    async (s) => {
      const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', 'now', '--interval', '0.5', '--timeout', '2']);
      assert.equal(r.code, 1);
      assert.equal(r.json.lastSeenPrice, 1200000);
    },
  );
});

test('--t0 sixty seconds back: elapsedSeconds starts at 60', async () => {
  await withServer(
    (req, res) => res.end(page(1500000, 999)),
    async (s) => {
      const t0 = new Date(Date.now() - 60_000).toISOString();
      const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', t0, '--interval', '0.5', '--timeout', '5']);
      assert.equal(r.code, 0, r.stderr);
      assert.ok(r.json.elapsedSeconds >= 60 && r.json.elapsedSeconds < 65, `elapsed ${r.json.elapsedSeconds}`);
      assert.equal(r.json.elapsedMinutes, 1);
    },
  );
});

test('build-info.json of the same origin adds builtAt, catalogFetchedAt, catalogHash; its failure changes nothing', async () => {
  const info = { builtAt: '2026-12-01T00:00:00Z', catalogFetchedAt: '2026-11-30T23:00:00Z', catalogHash: 'abc123' };
  await withServer(
    (req, res) => (req.url === '/build-info.json' ? res.end(JSON.stringify({ ...info, other: 1 })) : res.end(page(1500000, 9))),
    async (s) => {
      const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', 'now', '--interval', '0.5', '--timeout', '5']);
      assert.equal(r.code, 0);
      for (const [k, v] of Object.entries(info)) assert.equal(r.json[k], v);
      assert.equal(r.json.other, undefined);
    },
  );
  await withServer(
    (req, res) => (req.url === '/build-info.json' ? ((res.statusCode = 404), res.end()) : res.end(page(1500000, 9))),
    async (s) => {
      const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', 'now', '--interval', '0.5', '--timeout', '5']);
      assert.equal(r.code, 0);
      assert.equal(r.json.builtAt, undefined);
    },
  );
});

test('usage errors exit 2 and make no request', async () => {
  await withServer(
    (req, res) => res.end(page(1500000, 9)),
    async (s) => {
      const u = `${s.base}/p`;
      const future = new Date(Date.now() + 120_000).toISOString();
      const cases = [
        ['--url', u, '--t0', 'now'], // missing --expect-price
        ['--url', u, '--expect-price', '1500000.5', '--t0', 'now'],
        ['--url', u, '--expect-price', 'abc', '--t0', 'now'],
        ['--url', u, '--expect-price', '1500000', '--t0', future],
        ['--url', u, '--expect-price', '1500000'], // missing --t0
        ['--url', u, '--expect-price', '1500000', '--t0', 'yesterday'],
        ['--url', u, '--expect-price', '1500000', '--t0', 'now', '--interval', '-1'],
        ['--url', 'https://example.com/', '--expect-price', '1500000', '--t0', 'now'],
        ['--url', 'http://www.noithatminhphuc.com/', '--expect-price', '1500000', '--t0', 'now'],
        ['--url', 'https://www.noithatminhphuc.com/', '--expect-price', '1500000', '--t0', 'now', '--interval', '1'],
        ['--url', 'blob:https://www.noithatminhphuc.com/review-proof', '--expect-price', '1500000', '--t0', 'now'],
        ['--url', u, '--expect-price', '1500000', '--t0', 'now', '--bogus', '1'],
      ];
      for (const args of cases) {
        const r = await run(args);
        assert.equal(r.code, 2, `${args.join(' ')} -> ${r.code}`);
        assert.equal(r.stdout, '');
        noCanary(r);
        if (String(args[1]).startsWith('blob:')) assert.match(r.stderr, /--url must be/);
      }
      assert.equal(s.requests.length, 0);
    },
  );
});

// A redirect may only stay on the measured origin: a page (or /build-info.json) answered from
// another origin is not evidence that the requested live page shows the new price.
test('a redirect to another origin serving the expected price is not a PASS', async () => {
  await withServer(
    (req, res) => res.end(page(1500000, 999)),
    async (other) => {
      await withServer(
        (req, res) => {
          res.statusCode = 302;
          res.setHeader('location', `${other.base}${req.url}`);
          res.end();
        },
        async (s) => {
          const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', 'now', '--interval', '0.5', '--timeout', '2']);
          assert.equal(r.code, 1, r.stdout);
          assert.equal(r.json.detectedAt, null);
          assert.ok(r.json.errors >= 1);
          assert.equal(other.requests.length, 0, 'the other origin is never contacted');
        },
      );
    },
  );
});

test('a same-origin redirect (trailing slash) is still followed', async () => {
  await withServer(
    (req, res) => {
      if (req.url === '/p') {
        res.statusCode = 308;
        res.setHeader('location', '/p/');
        return res.end();
      }
      res.end(page(1500000, 999));
    },
    async (s) => {
      const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', 'now', '--interval', '0.5', '--timeout', '5']);
      assert.equal(r.code, 0, r.stdout + r.stderr);
    },
  );
});

test('build-info redirected to another origin is not reported', async () => {
  await withServer(
    (req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ builtAt: 'OTHER-ORIGIN', catalogFetchedAt: 'OTHER-ORIGIN', catalogHash: 'OTHER-ORIGIN' }));
    },
    async (other) => {
      await withServer(
        (req, res) => {
          if (req.url === '/build-info.json') {
            res.statusCode = 302;
            res.setHeader('location', `${other.base}/build-info.json`);
            return res.end();
          }
          res.end(page(1500000, 999));
        },
        async (s) => {
          const r = await run(['--url', `${s.base}/p`, '--expect-price', '1500000', '--t0', 'now', '--interval', '0.5', '--timeout', '5']);
          assert.equal(r.code, 0);
          assert.ok(!r.stdout.includes('OTHER-ORIGIN'), r.stdout);
          assert.equal(other.requests.length, 0);
        },
      );
    },
  );
});
