// Loopback HTTP server for the rebuild tests: stands in for the Vercel Deploy Hook, the Telegram
// Bot API and the live site's /build-info.json. Records every request (method, path, query,
// headers, body) so tests can assert what the outside service would have seen.
import http from 'node:http';

/**
 * respond(req, record, index) -> { status, body?, headers? } | 'hang' | 'reset'
 * `body` may be a string, a Buffer or a JSON value.
 */
export async function startLoopback(respond = () => ({ status: 200, body: '' })) {
  const requests = [];
  const hanging = new Set();
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', async () => {
      const url = new URL(req.url, 'http://loopback');
      const record = {
        method: req.method,
        path: url.pathname,
        search: url.search,
        query: Object.fromEntries(url.searchParams),
        headers: { ...req.headers },
        body: Buffer.concat(chunks).toString('utf8'),
      };
      requests.push(record);
      const out = await respond(req, record, requests.length - 1);
      if (out === 'hang') return void hanging.add(res);
      if (out === 'reset') return void req.socket.destroy();
      const body = out.body === undefined ? '' : typeof out.body === 'string' || Buffer.isBuffer(out.body) ? out.body : JSON.stringify(out.body);
      res.writeHead(out.status, { 'content-type': typeof out.body === 'object' && !Buffer.isBuffer(out.body) ? 'application/json' : 'text/plain', ...out.headers });
      res.end(body);
    });
  });
  const { promise, resolve } = Promise.withResolvers();
  server.listen(0, '127.0.0.1', resolve);
  await promise;
  const { port } = server.address();
  return {
    port,
    origin: `http://127.0.0.1:${port}`,
    requests,
    close: () => {
      const closed = Promise.withResolvers();
      for (const res of hanging) res.destroy();
      server.close(closed.resolve);
      server.closeAllConnections();
      return closed.promise;
    },
  };
}

/** Collects everything written to console.* while fn runs (and still prints nothing). */
export async function captureConsole(fn) {
  const lines = [];
  const saved = {};
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) {
    saved[k] = console[k];
    console[k] = (...args) => lines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  }
  try {
    return { result: await fn(), lines };
  } finally {
    Object.assign(console, saved);
  }
}
