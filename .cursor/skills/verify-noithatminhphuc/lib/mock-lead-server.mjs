#!/usr/bin/env node
// Local stand-in for Formspree / CRM lead endpoints. Records every request it
// receives (JSONL) so a drive can prove exactly what a real backend would have
// received. Never forwards anything anywhere.
//
//   node lib/mock-lead-server.mjs --port 4378 --log <evidence>/mock/requests.jsonl
//   GET /__health    -> {"ok":true,...}
//   GET /__requests  -> array of recorded requests
//   anything else    -> recorded, answered 200 with a visible "MOCK" page
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : dflt;
};
const port = Number(arg('port', 4378));
const logFile = arg('log');
if (!logFile) {
  console.error('mock-lead-server: --log <file> is required');
  process.exit(2);
}
fs.mkdirSync(path.dirname(logFile), { recursive: true });

const received = [];

function parseFields(contentType, raw) {
  if (!raw) return {};
  if (contentType.includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(raw));
  }
  if (contentType.includes('application/json')) {
    try { return JSON.parse(raw); } catch { return { _unparsedJson: raw }; }
  }
  return { _raw: raw };
}

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    if (req.method === 'GET' && req.url === '/__health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, service: 'verify-noithatminhphuc-mock-lead', pid: process.pid, received: received.length }));
      return;
    }
    if (req.method === 'GET' && req.url === '/__requests') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(received));
      return;
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    const contentType = String(req.headers['content-type'] || '');
    const entry = {
      seq: received.length + 1,
      ts: new Date().toISOString(),
      method: req.method,
      path: req.url,
      originalUrl: req.headers['x-verify-original-url'] || null,
      contentType,
      accept: req.headers.accept || null,
      referer: req.headers.referer || null,
      fields: parseFields(contentType, raw),
      rawBody: raw,
    };
    received.push(entry);
    fs.appendFileSync(logFile, JSON.stringify(entry) + '\n');
    console.log(`[mock] #${entry.seq} ${entry.method} ${entry.path} original=${entry.originalUrl}`);
    if (String(req.headers.accept || '').includes('application/json')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, mock: true, seq: entry.seq }));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>MOCK lead endpoint</title></head>
<body style="font-family:sans-serif;padding:2rem;background:#fff7d6">
<h1>MOCK lead endpoint (verify-noithatminhphuc)</h1>
<p>Request #${entry.seq} captured locally. No real Formspree / CRM endpoint was contacted.</p>
<p>Original target: <code>${escapeHtml(entry.originalUrl)}</code></p>
<pre>${escapeHtml(JSON.stringify(entry.fields, null, 2))}</pre>
</body></html>`);
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[mock] verify-noithatminhphuc mock lead server ready on http://127.0.0.1:${port} pid=${process.pid}`);
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => server.close(() => process.exit(0)));
}
