// Loopback stand-in for the Pancake POS Open API (read endpoints used by the catalog build).
// Serves the TSV fixture and records every request so tests can assert what POS would have seen.
import http from 'node:http';
import { readFileSync } from 'node:fs';

const FIXTURE = JSON.parse(readFileSync(new URL('../fixtures/pos/variations-tsv-2026-12-01.json', import.meta.url), 'utf8'));
export const MOCK_SHOP_ID = '407195186';

/**
 * mode: 'ok' | 'error500' | 'empty' | 'missing-price' | 'stranger' | 'hidden-extra' | 'shuffled'
 *       | 'hang' | 'redirect' | 'nonjson' | 'key-blocked'
 * currency: value reported by GET /shops/{id}
 */
export async function startMockPos({ mode = 'ok', currency = 'VND', rows = FIXTURE } = {}) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://mock');
    requests.push({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams) });
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (mode === 'error500') return send(500, { success: false });
    if (mode === 'hang') return undefined;
    if (mode === 'redirect') {
      res.writeHead(302, { location: 'http://127.0.0.1:9/elsewhere' });
      return res.end();
    }
    if (mode === 'nonjson') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end('<html>maintenance</html>');
    }
    if (mode === 'key-blocked') return send(429, { success: false, error_code: 109 });
    if (url.pathname === `/api/v1/shops/${MOCK_SHOP_ID}`) {
      return send(200, { success: true, shop: { id: Number(MOCK_SHOP_ID), name: 'mock', currency } });
    }
    if (url.pathname === `/api/v1/shops/${MOCK_SHOP_ID}/products/variations`) {
      const data = datasetFor(mode, rows);
      const pageSize = Number(url.searchParams.get('page_size') || 30);
      const pageNumber = Number(url.searchParams.get('page_number') || 1);
      return send(200, {
        success: true,
        data: data.slice((pageNumber - 1) * pageSize, pageNumber * pageSize),
        page_number: pageNumber,
        page_size: pageSize,
        total_entries: data.length,
        total_pages: Math.max(1, Math.ceil(data.length / pageSize)),
      });
    }
    return send(404, { success: false });
  });
  const { promise, resolve } = Promise.withResolvers();
  server.listen(0, '127.0.0.1', resolve);
  await promise;
  const { port } = server.address();
  return {
    port,
    baseUrl: `http://127.0.0.1:${port}/api/v1`,
    requests,
    close: () => {
      const closed = Promise.withResolvers();
      server.close(closed.resolve);
      server.closeAllConnections();
      return closed.promise;
    },
  };
}

let shuffleCalls = 0;

function datasetFor(mode, rows) {
  switch (mode) {
    case 'empty':
      return [];
    case 'missing-price':
      return rows.map((row, i) => (i === 7 ? { ...row, retail_price: undefined } : row));
    case 'stranger':
      return [...rows, { ...rows[0], id: 'fx-stranger', product: { ...rows[0].product, name: 'Ghế mới toanh - BQ' } }];
    case 'hidden-extra':
      return [...rows, { ...rows[0], id: 'fx-hidden', is_hidden: true, product: { ...rows[0].product, name: 'Ghế ẩn bí mật - HL' } }];
    case 'shuffled': {
      // Stable within one listing read (both pages), different order on each new read.
      const seed = Math.floor(shuffleCalls++ / 2) + 1;
      return [...rows].sort((a, b) => hash(a.id, seed) - hash(b.id, seed));
    }
    default:
      return rows;
  }
}

function hash(text, seed) {
  let h = seed * 2654435761;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 2246822519);
  return h >>> 0;
}
