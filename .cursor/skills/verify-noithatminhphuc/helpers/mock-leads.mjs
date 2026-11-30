#!/usr/bin/env node
/**
 * Dev-only lead mock for verification.
 * Accepts Formspree-shaped POSTs on /leads, /formspree, and /f/*.
 * Never forwards to Formspree, Pancake CRM, or any other network.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const host = '127.0.0.1';
const port = Number(process.env.VERIFY_MOCK_PORT || 0);
const logPath = process.env.VERIFY_MOCK_LOG;

if (!logPath) {
  console.error('VERIFY_MOCK_LOG is required');
  process.exit(1);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const contentType = req.headers['content-type'] || '';
      if (contentType.includes('application/json')) {
        try {
          resolve({ raw, parsed: JSON.parse(raw) });
        } catch {
          resolve({ raw, parsed: null });
        }
        return;
      }
      if (contentType.includes('application/x-www-form-urlencoded')) {
        resolve({ raw, parsed: Object.fromEntries(new URLSearchParams(raw)) });
        return;
      }
      resolve({ raw, parsed: null });
    });
    req.on('error', reject);
  });
}

function appendLog(record) {
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, `${JSON.stringify(record)}\n`, 'utf8');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${host}`);

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, service: 'verify-lead-mock' }));
    return;
  }

  const isLeadPost =
    req.method === 'POST' &&
    (url.pathname === '/leads' ||
      url.pathname === '/formspree' ||
      url.pathname.startsWith('/f/'));

  if (isLeadPost) {
    const body = await readBody(req);
    appendLog({
      at: new Date().toISOString(),
      method: req.method,
      path: url.pathname,
      contentType: req.headers['content-type'] || '',
      body: body.parsed ?? body.raw,
    });
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <title>Đã nhận liên hệ</title>
  </head>
  <body>
    <h1>Cảm ơn bạn đã liên hệ</h1>
    <p data-testid="lead-mock-success">Lead mock accepted. This is not Formspree or Pancake CRM.</p>
  </body>
</html>`);
    return;
  }

  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('verify-lead-mock: not found');
});

server.listen(port, host, () => {
  const addr = server.address();
  const bound = typeof addr === 'object' && addr ? addr.port : port;
  console.log(`VERIFY_MOCK_READY host=${host} port=${bound}`);
});
