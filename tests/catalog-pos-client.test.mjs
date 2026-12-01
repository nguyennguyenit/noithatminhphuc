// POS client. Acceptance: plans/261130-2307-ban-gon-pancake-pos/reports/fable-acceptance-dot1.md
// A1 (listing consistency), A2 (retry budget), A3 (redirect), A4 (base URL), A5 (key never leaked), C6 (currency).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { inspect } from 'node:util';
import { readFileSync } from 'node:fs';
import { fetchAllVariations, fetchShopCurrency } from '../src/lib/catalog/pos-client.ts';
import { resolvePosBaseUrl, POS_DEFAULT_BASE_URL } from '../src/lib/catalog/pos-base-url.ts';
import { PosFetchError, CatalogConfigError } from '../src/lib/catalog/errors.ts';

const KEY = 'KEY-CANARY-123';
const fixture = JSON.parse(readFileSync(new URL('./fixtures/pos/variations-tsv-2026-12-01.json', import.meta.url), 'utf8'));
const shopGet = JSON.parse(readFileSync(new URL('./fixtures/pos/openapi-shop-get-example.json', import.meta.url), 'utf8'));
const shopsList = JSON.parse(readFileSync(new URL('./fixtures/pos/openapi-shops-list-example.json', import.meta.url), 'utf8'));

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const page = (rows, pageNumber, total = fixture.length, totalPages = Math.ceil(total / 100)) =>
  json({ success: true, data: rows, page_number: pageNumber, page_size: 100, total_entries: total, total_pages: totalPages });

function recorder(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: new URL(url), init });
    return handler(new URL(url), calls.length, init);
  };
  return { calls, fetchImpl };
}

function sleeper() {
  const waits = [];
  return { waits, sleep: async (ms) => void waits.push(ms) };
}

const base = { baseUrl: 'http://127.0.0.1:9/api/v1', shopId: '407195186', apiKey: KEY, timeoutMs: 200 };
const okPage = (url) => {
  const n = Number(url.searchParams.get('page_number'));
  return page(n === 1 ? fixture.slice(0, 100) : fixture.slice(100), n);
};

function assertNoKey(error, logs = []) {
  const surfaces = [error.message, String(error), error.stack ?? '', JSON.stringify(error), inspect(error, { depth: null }),
    ...Object.getOwnPropertyNames(error).map((k) => String(error[k])), ...logs];
  for (const text of surfaces) assert.ok(!text.includes(KEY), `key leaked in: ${text.slice(0, 200)}`);
  assert.equal(error.cause, undefined);
}

// ---- A1 ------------------------------------------------------------------
test('A1: reads every page with page_size/page_number/api_key and accepts a consistent listing', async () => {
  const { calls, fetchImpl } = recorder(okPage);
  const listing = await fetchAllVariations({ ...base, fetchImpl, ...sleeper() });
  assert.equal(listing.totalEntries, 101);
  assert.equal(listing.variations.length, 101);
  assert.deepEqual(calls.map((c) => c.url.searchParams.get('page_number')), ['1', '2']);
  for (const c of calls) {
    assert.equal(c.url.pathname, '/api/v1/shops/407195186/products/variations');
    assert.equal(c.url.searchParams.get('page_size'), '100');
    assert.equal(c.url.searchParams.get('api_key'), KEY);
    assert.equal(c.init.redirect, 'manual');
  }
});

test('A1: duplicate id, missing row, or total_entries changing between pages -> 3 full reads, then unstable-pagination', async () => {
  const cases = {
    'duplicate id, total still 101': (n) => page(n === 1 ? fixture.slice(0, 100) : [fixture[5]], n),
    'one row missing': (n) => page(n === 1 ? fixture.slice(0, 100) : [], n),
    'total_entries changes on page 2': (n) => (n === 1 ? page(fixture.slice(0, 100), 1) : page(fixture.slice(100), 2, 102)),
    'empty page before the end': (n) => page(n === 1 ? [] : fixture.slice(100), n),
  };
  for (const [name, handler] of Object.entries(cases)) {
    const { calls, fetchImpl } = recorder((url) => handler(Number(url.searchParams.get('page_number'))));
    await assert.rejects(fetchAllVariations({ ...base, fetchImpl, ...sleeper() }), (e) => e instanceof PosFetchError && e.reason === 'unstable-pagination', name);
    assert.ok(calls.length >= 3 && calls.length <= 6, `${name}: ${calls.length} requests over 3 reads`);
    assert.equal(calls.filter((c) => c.url.searchParams.get('page_number') === '1').length, 3, `${name}: page 1 read 3 times`);
  }
});

test('A1: first read inconsistent, second consistent -> success after exactly 4 requests', async () => {
  let page1Reads = 0;
  const { calls, fetchImpl } = recorder((url) => {
    const n = Number(url.searchParams.get('page_number'));
    if (n === 1) page1Reads++;
    return page(n === 1 ? fixture.slice(0, 100) : page1Reads === 1 ? [fixture[5]] : fixture.slice(100), n);
  });
  const listing = await fetchAllVariations({ ...base, fetchImpl, ...sleeper() });
  assert.equal(new Set(listing.variations.map((v) => v.id)).size, 101);
  assert.equal(calls.length, 4);
});

test('A1: an empty shop (total 0, data []) is a valid empty listing; more than 50 pages is rejected', async () => {
  const empty = recorder(() => page([], 1, 0, 0));
  assert.deepEqual(await fetchAllVariations({ ...base, fetchImpl: empty.fetchImpl, ...sleeper() }), { totalEntries: 0, variations: [] });
  const huge = recorder(() => page(fixture.slice(0, 100), 1, 5100, 51));
  await assert.rejects(fetchAllVariations({ ...base, fetchImpl: huge.fetchImpl, ...sleeper() }), (e) => e.reason === 'unstable-pagination');
  assert.equal(huge.calls.length, 3, 'never pages past the cap');
});

// ---- A2 ------------------------------------------------------------------
test('A2: 503 x3 then 200 -> 4 calls with 1 s, 2 s, 4 s backoff', async () => {
  let n = 0;
  const { calls, fetchImpl } = recorder(() => (++n <= 3 ? json({}, 503) : page(fixture, 1, 101, 1)));
  const s = sleeper();
  const listing = await fetchAllVariations({ ...base, fetchImpl, ...s });
  assert.equal(listing.variations.length, 101);
  assert.equal(calls.length, 4);
  assert.deepEqual(s.waits, [1000, 2000, 4000]);
});

test('A2: 503 x4 -> 4 calls then failure; network error, timeout and non-JSON 200 are retried', async () => {
  const always = recorder(() => json({}, 503));
  await assert.rejects(fetchAllVariations({ ...base, fetchImpl: always.fetchImpl, ...sleeper() }), (e) => e instanceof PosFetchError && e.status === 503);
  assert.equal(always.calls.length, 4);

  const flaky = [() => { throw new TypeError('fetch failed'); }, () => new Response('<html>busy</html>', { status: 200 })];
  let i = 0;
  const mixed = recorder((url) => (i < flaky.length ? flaky[i++]() : okPage(url)));
  assert.equal((await fetchAllVariations({ ...base, fetchImpl: mixed.fetchImpl, ...sleeper() })).variations.length, 101);
  assert.equal(mixed.calls.length, 2 + 2);

  const hanging = recorder((_url, _n, init) => {
    const { promise, reject } = Promise.withResolvers();
    init.signal.addEventListener('abort', () => reject(init.signal.reason));
    return promise;
  });
  await assert.rejects(fetchAllVariations({ ...base, fetchImpl: hanging.fetchImpl, timeoutMs: 20, ...sleeper() }), (e) => e.reason === 'timeout');
  assert.equal(hanging.calls.length, 4);
});

test('A2: 4xx, success:false, 429 with error_code 109 and Retry-After > 30 s stop after one call', async () => {
  const cases = [
    [() => json({}, 400), 'http-status'],
    [() => json({}, 401), 'http-status'],
    [() => json({}, 403), 'http-status'],
    [() => json({}, 404), 'http-status'],
    [() => json({}, 422), 'http-status'],
    [() => json({ success: false, message: 'nope' }), 'api-error'],
    [() => json({ success: false, error_code: 109 }, 429), 'key-rejected'],
    [() => json({}, 429, { 'retry-after': '600' }), 'retry-after-too-long'],
  ];
  for (const [handler, reason] of cases) {
    const r = recorder(handler);
    await assert.rejects(fetchAllVariations({ ...base, fetchImpl: r.fetchImpl, ...sleeper() }), (e) => e instanceof PosFetchError && e.reason === reason, reason);
    assert.equal(r.calls.length, 1, reason);
  }
});

test('A2: 429 with Retry-After: 2 waits exactly 2000 ms instead of the backoff', async () => {
  let n = 0;
  const { calls, fetchImpl } = recorder(() => (++n === 1 ? json({}, 429, { 'retry-after': '2' }) : page(fixture, 1, 101, 1)));
  const s = sleeper();
  await fetchAllVariations({ ...base, fetchImpl, ...s });
  assert.equal(calls.length, 2);
  assert.deepEqual(s.waits, [2000]);
});

// ---- A3 ------------------------------------------------------------------
async function loopbackServer(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push(req.url);
    handler(req, res);
  });
  const listening = Promise.withResolvers();
  server.listen(0, '127.0.0.1', listening.resolve);
  await listening.promise;
  return {
    requests,
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      const closed = Promise.withResolvers();
      server.close(closed.resolve);
      return closed.promise;
    },
  };
}

test('A3: a real 302 is never followed and never retried (server A gets 1 request, B gets 0)', async () => {
  const b = await loopbackServer((_req, res) => res.end('{}'));
  const a = await loopbackServer((_req, res) => {
    res.writeHead(302, { location: `${b.url}/stolen` });
    res.end();
  });
  try {
    const logs = [];
    const error = await fetchAllVariations({ ...base, baseUrl: `${a.url}/api/v1`, log: (l) => logs.push(l), ...sleeper() }).catch((e) => e);
    assert.ok(error instanceof PosFetchError && error.reason === 'redirect', String(error));
    assert.equal(a.requests.length, 1);
    assert.equal(b.requests.length, 0);
    assertNoKey(error, logs);
  } finally {
    await a.close();
    await b.close();
  }
});

// ---- A4 ------------------------------------------------------------------
test('A4: base URL accepted only on the parsed production URL or an http loopback mock', () => {
  const accept = {
    'https://pos.pages.fm/api/v1': POS_DEFAULT_BASE_URL,
    'https://pos.pages.fm/api/v1/': POS_DEFAULT_BASE_URL,
    'https://pos.pages.fm:443/api/v1': POS_DEFAULT_BASE_URL,
    'http://127.0.0.1:9/x': 'http://127.0.0.1:9/x',
    'http://localhost:9': 'http://localhost:9',
    'http://[::1]:9': 'http://[::1]:9',
  };
  assert.equal(resolvePosBaseUrl(undefined), POS_DEFAULT_BASE_URL);
  assert.equal(resolvePosBaseUrl('  '), POS_DEFAULT_BASE_URL);
  for (const [raw, expected] of Object.entries(accept)) assert.equal(resolvePosBaseUrl(raw), expected, raw);
  const reject = [
    'http://pos.pages.fm/api/v1', 'https://pos.pages.fm/api/v2', 'https://pos.pages.fm:8443/api/v1',
    'https://pos.pages.fm.evil.test/api/v1', 'https://u:p@pos.pages.fm/api/v1', 'http://u:p@127.0.0.1:9',
    'http://0.0.0.0:9', 'https://127.0.0.1:9', 'ftp://127.0.0.1', 'http://evil.test',
    'https://pos.pages.fm/api/v1?x=1', 'https://pos.pages.fm/api/v1#x', 'pos.pages.fm/api/v1',
  ];
  const messages = new Set();
  for (const raw of reject) {
    assert.throws(() => resolvePosBaseUrl(raw), (e) => e instanceof CatalogConfigError && e.code === 'pos-base-url' && messages.add(e.message) !== undefined, raw);
  }
  // One fixed message for every rejected value: the raw value (maybe with user:pass) is never echoed.
  assert.equal(messages.size, 1);
  assert.ok(![...messages][0].includes('u:p'));
});

// ---- A5 ------------------------------------------------------------------
test('A5: errors and logs never carry the key, even when fetch quotes the URL in message and cause', async () => {
  const logs = [];
  const { calls, fetchImpl } = recorder((url) => {
    throw new TypeError(`fetch failed ${url.href}`, { cause: new Error(url.href) });
  });
  const error = await fetchAllVariations({ ...base, fetchImpl, log: (l) => logs.push(l), ...sleeper() }).catch((e) => e);
  assert.ok(error instanceof PosFetchError);
  assert.ok(calls[0].url.href.includes(KEY), 'positive control: the key was on the request');
  assert.ok(logs.length > 0, 'retries were logged');
  assert.deepEqual(Object.keys(error).sort(), ['name', 'page', 'reason', 'status'], 'PosFetchError carries only {reason, status, page}');
  assertNoKey(error, logs);
});

// ---- currency (Fable C6) -------------------------------------------------
test('C6: shop currency from /shops/{id}, then /shops; VND100 divides by 100; never assumed', async () => {
  const withCurrency = (currency) => ({ ...shopGet, shop: { ...shopGet.shop, id: 407195186, currency } });
  for (const [currency, divisor] of [['VND', 1], ['VND100', 100]]) {
    const { fetchImpl } = recorder(() => json(withCurrency(currency)));
    assert.deepEqual(await fetchShopCurrency({ ...base, fetchImpl, ...sleeper() }), { currency, divisor });
  }
  const usd = recorder(() => json(withCurrency('USD')));
  await assert.rejects(fetchShopCurrency({ ...base, fetchImpl: usd.fetchImpl, ...sleeper() }), (e) => e instanceof CatalogConfigError && e.code === 'currency-unsupported');

  const list = { ...shopsList, shops: shopsList.shops.map((s) => ({ ...s, id: 407195186 })) };
  const noPermission = recorder((url) => (url.pathname.endsWith('/shops') ? json(list) : json({ success: false }, 403)));
  await assert.rejects(fetchShopCurrency({ ...base, fetchImpl: noPermission.fetchImpl, ...sleeper() }), (e) => e instanceof CatalogConfigError && e.code === 'currency-unknown');
  assert.deepEqual(noPermission.calls.map((c) => c.url.pathname), ['/api/v1/shops/407195186', '/api/v1/shops']);

  const listWithCurrency = recorder((url) => (url.pathname.endsWith('/shops') ? json({ shops: [{ id: 407195186, currency: 'VND' }] }) : json({}, 403)));
  assert.deepEqual(await fetchShopCurrency({ ...base, fetchImpl: listWithCurrency.fetchImpl, ...sleeper() }), { currency: 'VND', divisor: 1 });

  const overridden = recorder(() => json({}, 500));
  assert.deepEqual(await fetchShopCurrency({ ...base, fetchImpl: overridden.fetchImpl, override: 'VND' }), { currency: 'VND', divisor: 1 });
  assert.equal(overridden.calls.length, 0);
});
