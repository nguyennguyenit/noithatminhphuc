#!/usr/bin/env node
// Measures how long a price change takes to show on the live page.
//
//   node scripts/measure-price-to-live.mjs --url <page> --expect-price <integer> --t0 <ISO|now>
//        [--interval <seconds, default 15>] [--timeout <seconds, default 1800>]
//
// Page price = the set of `data-price-from` values on elements that are NOT inside an <a>
// (related-product cards live inside <a> and are ignored). A poll matches when that set is
// exactly {expect-price}. Every poll sends `cache-control: no-cache`.
// Redirects are followed only within the origin of --url; a redirect elsewhere counts as a failed
// poll (and drops the build-info fields), so another site can never produce a PASS.
// --url: https://www.noithatminhphuc.com/… or http on loopback (127.0.0.1, localhost, [::1]).
// Production host needs --interval >= 5. --t0 may not be more than 60 s in the future.
// Output: one human line, then one JSON line. When /build-info.json of the same origin is
// readable, builtAt, catalogFetchedAt and catalogHash are added (a read failure changes nothing).
// If the first poll already matches, the time is only an upper bound: the change may have
// gone live before t0.
// Exit codes: 0 new price seen · 1 timed out · 2 usage error (no request is made).
import { setTimeout as sleep } from 'node:timers/promises';

const PROD_HOST = 'www.noithatminhphuc.com';
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
const REQUEST_TIMEOUT_MS = 10_000;

class UsageError extends Error {}

function parseArgs(argv) {
  const known = { '--url': 'url', '--expect-price': 'expect', '--t0': 't0', '--interval': 'interval', '--timeout': 'timeout' };
  const raw = {};
  for (let i = 0; i < argv.length; i++) {
    const key = known[argv[i]];
    if (!key) throw new UsageError(`unknown argument ${JSON.stringify(argv[i])}`);
    const value = argv[++i];
    if (value === undefined || value.startsWith('--')) throw new UsageError(`${argv[i - 1]} needs a value`);
    if (key in raw) throw new UsageError(`${argv[i - 1]} given twice`);
    raw[key] = value;
  }
  for (const k of ['url', 'expect', 't0']) {
    if (raw[k] === undefined) throw new UsageError(`missing --${k === 'expect' ? 'expect-price' : k}`);
  }
  let url;
  try {
    url = new URL(raw.url);
  } catch {
    throw new UsageError('--url is not a valid URL');
  }
  const production = url.protocol === 'https:' && url.hostname === PROD_HOST && !url.port;
  const loopback = url.protocol === 'http:' && LOOPBACK.has(url.hostname);
  if (!production && !loopback) throw new UsageError(`--url must be https://${PROD_HOST}/… or http on loopback`);
  if (!/^[1-9]\d{0,14}$/.test(raw.expect)) throw new UsageError('--expect-price must be a positive integer');
  const num = (name, v, dflt) => {
    if (v === undefined) return dflt;
    if (!/^\d+(\.\d+)?$/.test(v) || !Number.isFinite(Number(v))) throw new UsageError(`${name} must be a non-negative number`);
    return Number(v);
  };
  const interval = num('--interval', raw.interval, 15);
  const timeout = num('--timeout', raw.timeout, 1800);
  if (timeout <= 0) throw new UsageError('--timeout must be > 0');
  if (production && interval < 5) throw new UsageError('--interval must be >= 5 for the production host');
  let t0;
  if (raw.t0 === 'now') {
    t0 = Date.now();
  } else {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(raw.t0)) {
      throw new UsageError('--t0 must be an ISO 8601 timestamp with zone, or "now"');
    }
    t0 = Date.parse(raw.t0);
    if (Number.isNaN(t0)) throw new UsageError('--t0 is not a valid timestamp');
    if (t0 > Date.now() + 60_000) throw new UsageError('--t0 is more than 60 s in the future');
  }
  return { url, expect: Number(raw.expect), t0, interval, timeout };
}

// Set of data-price-from values on tags outside any <a>.
function pagePrices(html) {
  const prices = new Set();
  const tag = /<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
  let anchorDepth = 0;
  for (const m of html.matchAll(tag)) {
    const [, closing, name, attrs] = m;
    if (name.toLowerCase() === 'a') {
      if (closing) anchorDepth = Math.max(0, anchorDepth - 1);
      else if (!attrs.endsWith('/')) anchorDepth++;
      continue;
    }
    if (closing || anchorDepth > 0) continue;
    const v = /(?:^|\s)data-price-from\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/.exec(attrs);
    if (!v) continue;
    const n = Number(v[1] ?? v[2] ?? v[3]);
    if (Number.isFinite(n)) prices.add(n);
  }
  return prices;
}

const MAX_REDIRECTS = 5;

// Redirects are followed by hand and only within the origin being measured: a page or a
// build-info answered by another origin proves nothing about the requested live site.
async function fetchText(url) {
  let current = new URL(url);
  for (let hops = 0; ; hops++) {
    const res = await fetch(current, { headers: { 'cache-control': 'no-cache' }, redirect: 'manual', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      const location = res.headers.get('location');
      const next = location ? new URL(location, current) : null;
      if (!next || next.origin !== current.origin) throw new Error(`HTTP ${res.status}: redirect off origin`);
      if (hops >= MAX_REDIRECTS) throw new Error('too many redirects');
      current = next;
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  }
}

async function readBuildInfo(url) {
  try {
    const info = JSON.parse(await fetchText(new URL('/build-info.json', url)));
    const out = {};
    for (const k of ['builtAt', 'catalogFetchedAt', 'catalogHash']) if (info?.[k] !== undefined) out[k] = info[k];
    return out;
  } catch {
    return {};
  }
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    if (!(err instanceof UsageError)) throw err;
    process.stderr.write(`measure-price-to-live: ${err.message}; see the header of scripts/measure-price-to-live.mjs\n`);
    return 2;
  }
  const { url, expect, t0, interval, timeout } = opts;
  const deadline = Date.now() + timeout * 1000;
  let polls = 0;
  let errors = 0;
  let last = null;
  let detectedAt = null;
  let firstPoll = false;

  for (;;) {
    polls++;
    try {
      const prices = [...pagePrices(await fetchText(url))].sort((a, b) => a - b);
      last = prices.length === 0 ? null : prices.length === 1 ? prices[0] : prices;
      if (prices.length === 1 && prices[0] === expect) {
        detectedAt = Date.now();
        firstPoll = polls === 1;
        break;
      }
    } catch {
      errors++;
    }
    if (Date.now() + interval * 1000 >= deadline) break;
    await sleep(interval * 1000);
  }

  const result = { url: url.href, expectPrice: expect, t0: new Date(t0).toISOString() };
  if (detectedAt !== null) {
    const seconds = (detectedAt - t0) / 1000;
    Object.assign(result, {
      detectedAt: new Date(detectedAt).toISOString(),
      elapsedSeconds: Math.round(seconds * 10) / 10,
      elapsedMinutes: Number((seconds / 60).toFixed(1)),
    });
  } else {
    Object.assign(result, { detectedAt: null, elapsedSeconds: null, elapsedMinutes: null });
  }
  Object.assign(result, { polls, errors, firstPoll, lastSeenPrice: last });
  if (detectedAt !== null) Object.assign(result, await readBuildInfo(url));

  if (detectedAt === null) {
    console.log(`Hết giờ sau ${timeout} s: chưa thấy giá ${expect} (lần đọc cuối: ${JSON.stringify(last)}).`);
  } else if (firstPoll) {
    console.log(
      `Đã thấy giá ${expect} ngay lần poll đầu, ${result.elapsedSeconds} s (${result.elapsedMinutes} phút) sau t0: chỉ là cận trên, giá có thể đã lên trang trước t0.`,
    );
  } else {
    console.log(`Giá ${expect} lên trang sau ${result.elapsedSeconds} s (${result.elapsedMinutes} phút) kể từ t0, qua ${polls} lần poll.`);
  }
  console.log(JSON.stringify(result));
  return detectedAt === null ? 1 : 0;
}

process.exitCode = await main();
