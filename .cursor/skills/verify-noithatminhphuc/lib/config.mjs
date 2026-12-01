// Shared constants for the noithatminhphuc verification harness.
// Every value here is grounded in the repo: astro dev (package.json "dev"),
// hardcoded Sanity project (astro.config.mjs / src/lib/sanity.ts), and the
// Formspree form action in src/pages/lien-he.astro.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SKILL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REPO_DIR = path.resolve(SKILL_DIR, '../../..');

export const HOST = '127.0.0.1';
export const PORT = Number(process.env.VERIFY_PORT || 4377);
export const MOCK_PORT = Number(process.env.VERIFY_MOCK_PORT || 4378);
export const BASE_URL = `http://${HOST}:${PORT}`;
export const MOCK_URL = `http://${HOST}:${MOCK_PORT}`;

export const STATE_DIR = process.env.VERIFY_STATE_DIR
  ? path.resolve(process.env.VERIFY_STATE_DIR)
  : path.join(SKILL_DIR, '.state');
export const STATE_FILE = path.join(STATE_DIR, `instance-${PORT}.json`);

// Lead / CRM / form backends. Any browser request to these hosts is re-routed
// to the local mock and never leaves the machine.
export const LEAD_HOST_PATTERNS = [
  /(^|\.)formspree\.io$/i,
  /pancake/i,
  /(^|\.)getform\.io$/i,
  /(^|\.)hsforms\.com$/i,
  /(^|\.)hubspot(api)?\.com$/i,
  /(^|\.)web3forms\.com$/i,
  /(^|\.)formsubmit\.co$/i,
  /(^|\.)emailjs\.com$/i,
];

// Read-only third-party assets the pages legitimately load (fonts, CMS images).
// GET only; anything else external is aborted and logged.
export const EXTERNAL_READ_ALLOW = [
  /^fonts\.googleapis\.com$/i,
  /^fonts\.gstatic\.com$/i,
  /^cdn\.sanity\.io$/i,
];

export const SITE_TITLE = 'Nội Thất Minh Phúc';

export function newRunId() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  const rand = Math.random().toString(36).slice(2, 8);
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${ms}-${process.pid}-${rand}`;
}

export function newLaunchToken() {
  return `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// Evidence root: $VERIFY_EVIDENCE_DIR, else <skill>/runs (gitignored).
export function evidenceDirFor(runId) {
  const root = process.env.VERIFY_EVIDENCE_DIR
    ? path.resolve(process.env.VERIFY_EVIDENCE_DIR)
    : path.join(SKILL_DIR, 'runs');
  return path.join(root, runId);
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function writeJson(file, data) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
