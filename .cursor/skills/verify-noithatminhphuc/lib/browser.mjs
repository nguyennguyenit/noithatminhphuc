// Playwright helpers: a browser context with an egress policy, per-page
// observers (console, page errors, HTTP >= 400, failed requests), and evidence
// capture (screenshot + ARIA snapshot).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { HOST, PORT, MOCK_PORT, MOCK_URL, LEAD_HOST_PATTERNS, EXTERNAL_READ_ALLOW, IMAGE_READ_ALLOW, ensureDir } from './config.mjs';

export async function launchBrowser() {
  return chromium.launch({ headless: true });
}

// Egress policy, applied to every request the page makes:
//   our dev server / mock      -> continue
//   lead/CRM host (Formspree, POS API) -> re-routed to the local mock, response fulfilled from the mock
//   allow-listed read (GET)    -> continue (fonts; POS product photos: resourceType image only)
//   anything else              -> aborted and logged as blocked-external
export async function newContext(browser, { netlog, viewport = { width: 1366, height: 900 }, isMobile = false } = {}) {
  const context = await browser.newContext({ viewport, isMobile, hasTouch: isMobile, locale: 'vi-VN' });
  await context.route('**/*', async (route) => {
    const req = route.request();
    let u;
    try { u = new URL(req.url()); } catch { return route.continue(); }
    if (u.protocol === 'data:' || u.protocol === 'blob:') return route.continue();
    const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
    if (u.hostname === HOST && (port === PORT || port === MOCK_PORT)) return route.continue();
    if (LEAD_HOST_PATTERNS.some((re) => re.test(u.hostname))) {
      const target = `${MOCK_URL}/_intercepted/${u.hostname}${u.pathname}${u.search}`;
      const headers = { ...req.headers(), 'x-verify-original-url': req.url() };
      delete headers.host;
      netlog.push({ kind: 'lead-rerouted-to-mock', method: req.method(), from: req.url(), to: target, ts: Date.now() });
      const response = await route.fetch({ url: target, headers });
      return route.fulfill({ response });
    }
    const readAllowed = EXTERNAL_READ_ALLOW.some((re) => re.test(u.hostname))
      || (req.resourceType() === 'image' && IMAGE_READ_ALLOW.some((re) => re.test(u.hostname)));
    if (req.method() === 'GET' && readAllowed) {
      netlog.push({ kind: 'external-read-allowed', method: 'GET', url: req.url(), resourceType: req.resourceType() });
      return route.continue();
    }
    netlog.push({ kind: 'blocked-external', method: req.method(), url: req.url(), resourceType: req.resourceType() });
    return route.abort('blockedbyclient');
  });
  return context;
}

// Attach observers to a page; returns a live record of what happened on it.
export function observe(page, label) {
  const rec = { label, console: [], pageErrors: [], httpErrors: [], failedRequests: [], documents: [] };
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') {
      rec.console.push({ type: m.type(), text: m.text(), url: page.url(), location: m.location() });
    }
  });
  page.on('pageerror', (e) => rec.pageErrors.push({ message: e.message, url: page.url() }));
  page.on('response', (r) => {
    const req = r.request();
    if (req.isNavigationRequest() && req.frame() === page.mainFrame()) {
      rec.documents.push({ url: r.url(), status: r.status() });
    }
    if (r.status() >= 400) rec.httpErrors.push({ url: r.url(), status: r.status(), resourceType: req.resourceType(), page: page.url() });
  });
  page.on('requestfailed', (req) => {
    const failure = req.failure()?.errorText || 'unknown';
    rec.failedRequests.push({ url: req.url(), failure, blockedByPolicy: failure.includes('BLOCKED_BY_CLIENT'), page: page.url() });
  });
  return rec;
}

// Main-frame document status of the most recent navigation.
export function lastDocStatus(rec) {
  return rec.documents.length ? rec.documents[rec.documents.length - 1].status : null;
}

// Screenshot (full page) + ARIA snapshot of <body>. Returns the file paths.
export async function capture(page, dir, name) {
  ensureDir(dir);
  const png = path.join(dir, `${name}.png`);
  const aria = path.join(dir, `${name}.aria.yml`);
  await page.screenshot({ path: png, fullPage: true });
  try {
    const snap = await page.locator('body').ariaSnapshot({ timeout: 10000 });
    fs.writeFileSync(aria, `# url: ${page.url()}\n${snap}\n`);
  } catch (e) {
    fs.writeFileSync(aria, `# url: ${page.url()}\n# ariaSnapshot failed: ${e.message}\n`);
  }
  return [png, aria];
}

// Console errors that point at a script/app problem. "Failed to load resource"
// lines are network failures: same-origin ones are reported by the asset checks
// (httpErrors), and ERR_BLOCKED_BY_CLIENT ones are caused by the egress policy.
export function jsConsoleErrors(rec) {
  return rec.console.filter((c) => c.type === 'error' && !c.text.startsWith('Failed to load resource'));
}

export async function settle(page) {
  await page.waitForLoadState('load');
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
}
