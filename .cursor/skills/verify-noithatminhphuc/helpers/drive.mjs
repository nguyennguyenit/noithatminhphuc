#!/usr/bin/env node
/**
 * Drive the Nội Thất Minh Phúc storefront like a user.
 * Usage:
 *   node drive.mjs --state /tmp/.../state.env --feature home-and-nav
 *   node drive.mjs --state /tmp/.../state.env --feature contact-form
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

function parseArgs(argv) {
  const args = { state: process.env.VERIFY_STATE, feature: null, headed: false };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    if (key === '--state') args.state = argv[++i];
    else if (key === '--feature') args.feature = argv[++i];
    else if (key === '--headed') args.headed = true;
    else throw new Error(`Unknown argument: ${key}`);
  }
  return args;
}

function loadState(statePath) {
  if (!statePath || !fs.existsSync(statePath)) {
    throw new Error(`VERIFY_STATE required and must exist. Got: ${statePath || '(empty)'}`);
  }
  const state = {};
  for (const line of fs.readFileSync(statePath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    state[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
  }
  for (const key of ['VERIFY_BASE_URL', 'VERIFY_RUN_ID', 'VERIFY_MOCK_URL', 'VERIFY_EVIDENCE_DIR']) {
    if (!state[key]) throw new Error(`state.env missing ${key}`);
  }
  return state;
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function writeText(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, value.endsWith('\n') ? value : `${value}\n`, 'utf8');
}

function isInternalPath(href) {
  if (!href) return false;
  if (href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return false;
  if (href.startsWith('#')) return false;
  if (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('//')) return false;
  return href.startsWith('/');
}

function normalizePath(href) {
  const url = new URL(href, 'http://127.0.0.1');
  return url.pathname;
}

function skipPath(pathname) {
  return pathname.startsWith('/studio');
}

function blockedOutbound(urlString) {
  try {
    const host = new URL(urlString).hostname;
    return (
      host === 'formspree.io' ||
      host.endsWith('.formspree.io') ||
      host === 'pancake.vn' ||
      host.endsWith('.pancake.vn') ||
      host === 'pos.pages.fm' ||
      host.endsWith('.pages.fm')
    );
  } catch {
    return false;
  }
}

async function launchBrowser(headed) {
  const attempts = [
    { channel: 'chrome', args: ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage'] },
    { args: ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage'] },
  ];
  let lastError;
  for (const opts of attempts) {
    try {
      return await chromium.launch({
        headless: !headed,
        ...opts,
      });
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function attachCollectors(page) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedResponses = [];
  const blocked = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (error) => {
    pageErrors.push(String(error));
  });
  page.on('response', (response) => {
    const status = response.status();
    const url = response.url();
    if (status >= 400) {
      failedResponses.push({ status, url, request: response.request().resourceType() });
    }
  });
  page.on('request', (request) => {
    if (blockedOutbound(request.url())) {
      blocked.push(request.url());
    }
  });

  return { consoleErrors, pageErrors, failedResponses, blocked };
}

async function installSafetyNets(page, mockUrl) {
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (blockedOutbound(url)) {
      await route.fulfill({
        status: 599,
        contentType: 'text/plain',
        body: 'blocked by verify-noithatminhphuc: outbound lead host',
      });
      return;
    }
    await route.continue();
  });
  return mockUrl;
}

async function collectInternalLinks(page) {
  return page.evaluate(() => {
    const nodes = [...document.querySelectorAll('a[href]')];
    return nodes.map((node) => ({
      href: node.getAttribute('href') || '',
      text: (node.textContent || '').replace(/\s+/g, ' ').trim(),
      region: node.closest('header') ? 'header' : node.closest('footer') ? 'footer' : 'main',
    }));
  });
}

async function statusOf(request, baseUrl, pathname) {
  const url = new URL(pathname, baseUrl).toString();
  const response = await request.get(url, { maxRedirects: 0, timeout: 20000 });
  const headers = response.headers();
  const location = headers.location || headers.Location || null;
  let finalStatus = response.status();
  let finalUrl = url;
  if (response.status() >= 300 && response.status() < 400 && location) {
    const next = new URL(location, url).toString();
    const follow = await request.get(next, { maxRedirects: 5, timeout: 20000 });
    finalStatus = follow.status();
    finalUrl = follow.url();
  }
  return {
    pathname,
    url,
    status: response.status(),
    location,
    finalStatus,
    finalUrl,
    ok: finalStatus >= 200 && finalStatus < 400 && finalStatus !== 404,
  };
}

async function driveHomeAndNav(page, request, state, outDir) {
  const collectors = attachCollectors(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  const homeResponse = await page.goto(`${state.VERIFY_BASE_URL}/`, { waitUntil: 'load' });
  await page.waitForTimeout(500);

  const title = await page.title();
  const heading = await page.locator('h1').first().textContent();
  await page.screenshot({ path: path.join(outDir, '01-home-desktop.png'), fullPage: true });

  const navLabels = await page.locator('header nav a, header a').evaluateAll((nodes) =>
    nodes.map((node) => ({
      href: node.getAttribute('href') || '',
      text: (node.textContent || '').replace(/\s+/g, ' ').trim(),
    })),
  );

  const links = await collectInternalLinks(page);
  const uniquePaths = [...new Set(links.map((link) => normalizePath(link.href)).filter((href) => isInternalPath(href) && !skipPath(href)))];
  const linkResults = [];
  for (const pathname of uniquePaths) {
    linkResults.push(await statusOf(request, state.VERIFY_BASE_URL, pathname));
  }

  const desktopNavBroken = linkResults.filter((row) => !row.ok);
  writeJson(path.join(outDir, 'nav-labels.json'), navLabels);
  writeJson(path.join(outDir, 'internal-links.json'), { links, uniquePaths, linkResults });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${state.VERIFY_BASE_URL}/`, { waitUntil: 'load' });
  await page.locator('#mobile-menu-toggle').click();
  await page.screenshot({ path: path.join(outDir, '02-home-mobile-menu.png'), fullPage: true });
  await page.setViewportSize({ width: 1280, height: 800 });

  const primaryNav = [
    { name: 'Sản phẩm', href: '/san-pham' },
    { name: 'Bộ sưu tập', href: '/bo-suu-tap' },
    { name: 'Blog', href: '/blog' },
    { name: 'Liên hệ', href: '/lien-he' },
  ];
  const clickResults = [];
  for (const item of primaryNav) {
    await page.goto(`${state.VERIFY_BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    const link = page.locator(`header a[href="${item.href}"]`).first();
    const visible = await link.isVisible();
    if (visible) {
      await Promise.all([
        page.waitForLoadState('load'),
        link.click(),
      ]);
    } else {
      await page.goto(`${state.VERIFY_BASE_URL}${item.href}`, { waitUntil: 'load' });
    }
    clickResults.push({
      name: item.name,
      href: item.href,
      visibleInHeader: visible,
      finalUrl: page.url(),
      title: await page.title(),
    });
    const safe = item.href.replace(/\W+/g, '-').replace(/^-|-$/g, '');
    await page.screenshot({ path: path.join(outDir, `03-nav-${safe}.png`), fullPage: true });
  }

  const asset404s = collectors.failedResponses.filter(
    (row) => row.status === 404 && (row.request === 'image' || row.request === 'stylesheet' || row.request === 'font'),
  );
  const link404s = linkResults.filter((row) => row.finalStatus === 404 || row.status === 404);

  const checks = [
    {
      id: 'home-status',
      ok: homeResponse !== null && homeResponse.status() === 200,
      detail: `GET / status ${homeResponse?.status()}`,
    },
    {
      id: 'home-title',
      ok: Boolean(title && title.includes('Minh Phúc')),
      detail: `title=${title}`,
    },
    {
      id: 'home-h1',
      ok: Boolean(heading && heading.replace(/\s+/g, ' ').includes('Nội thất đẹp')),
      detail: `h1=${(heading || '').replace(/\s+/g, ' ').trim()}`,
    },
    {
      id: 'header-nav-labels',
      ok: ['Sản phẩm', 'Bộ sưu tập', 'Blog', 'Liên hệ'].every((label) =>
        navLabels.some((row) => row.text.includes(label)),
      ),
      detail: 'header contains Sản phẩm, Bộ sưu tập, Blog, Liên hệ',
    },
    {
      id: 'no-page-errors',
      ok: collectors.pageErrors.length === 0,
      detail: collectors.pageErrors.join(' | ') || 'none',
    },
    {
      id: 'no-console-errors',
      ok: collectors.consoleErrors.length === 0,
      detail: collectors.consoleErrors.join(' | ') || 'none',
    },
    {
      id: 'no-internal-link-404s',
      ok: link404s.length === 0,
      detail: link404s.length
        ? link404s.map((row) => `${row.pathname} -> ${row.finalStatus}`).join(', ')
        : 'none',
    },
    {
      id: 'no-blocked-outbound',
      ok: collectors.blocked.length === 0,
      detail: collectors.blocked.join(', ') || 'none',
    },
  ];

  const result = {
    feature: 'home-and-nav',
    passed: checks.every((check) => check.ok),
    title,
    heading,
    checks,
    clickResults,
    link404s,
    asset404s,
    failedResponses: collectors.failedResponses,
    consoleErrors: collectors.consoleErrors,
    pageErrors: collectors.pageErrors,
    desktopNavBroken,
  };
  writeJson(path.join(outDir, 'result.json'), result);
  writeText(
    path.join(outDir, 'summary.txt'),
    [
      `feature=home-and-nav passed=${result.passed}`,
      ...checks.map((check) => `${check.ok ? 'PASS' : 'FAIL'} ${check.id}: ${check.detail}`),
      asset404s.length ? `NOTE asset 404s: ${asset404s.map((row) => `${row.status} ${row.url}`).join(', ')}` : 'NOTE asset 404s: none',
    ].join('\n'),
  );
  return result;
}

async function driveContactForm(page, request, state, outDir) {
  const collectors = attachCollectors(page);
  await installSafetyNets(page, state.VERIFY_MOCK_URL);

  await page.setViewportSize({ width: 1280, height: 800 });
  const contactResponse = await page.goto(`${state.VERIFY_BASE_URL}/lien-he`, { waitUntil: 'load' });
  await page.screenshot({ path: path.join(outDir, '01-contact-empty.png'), fullPage: true });

  const formInfo = await page.evaluate(() => {
    const form = document.getElementById('contact-form');
    if (!form) return { present: false };
    const fields = [...form.querySelectorAll('input, select, textarea, button')].map((el) => ({
      tag: el.tagName.toLowerCase(),
      id: el.id,
      name: el.getAttribute('name'),
      type: el.getAttribute('type'),
      required: el.required,
      label: document.querySelector(`label[for="${el.id}"]`)?.textContent?.replace(/\s+/g, ' ').trim() || null,
    }));
    return {
      present: true,
      action: form.getAttribute('action'),
      method: form.getAttribute('method'),
      fields,
    };
  });
  writeJson(path.join(outDir, 'form-info.json'), formInfo);

  const mockBefore = fs.existsSync(state.VERIFY_MOCK_LOG)
    ? fs.readFileSync(state.VERIFY_MOCK_LOG, 'utf8')
    : '';

  // Invalid: submit with required fields empty. HTML5 constraint validation should block.
  const invalid = await page.evaluate(() => {
    const form = document.getElementById('contact-form');
    if (!form) return { present: false };
    form.reset();
    const name = form.querySelector('#name');
    const phone = form.querySelector('#phone');
    const message = form.querySelector('#message');
    if (name) name.value = '';
    if (phone) phone.value = '';
    if (message) message.value = '';
    const submitted = form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    return {
      present: true,
      reportValid: form.reportValidity(),
      nativeSubmitNotPrevented: submitted,
      nameMissing: name?.validity.valueMissing ?? null,
      phoneMissing: phone?.validity.valueMissing ?? null,
      messageMissing: message?.validity.valueMissing ?? null,
      validationMessage: name?.validationMessage || phone?.validationMessage || message?.validationMessage || '',
    };
  });
  await page.locator('#contact-form button[type="submit"]').click({ noWaitAfter: true });
  await page.waitForTimeout(400);
  const stillOnContactAfterInvalid = new URL(page.url()).pathname === '/lien-he';
  await page.screenshot({ path: path.join(outDir, '02-contact-invalid.png'), fullPage: true });

  const mockAfterInvalid = fs.existsSync(state.VERIFY_MOCK_LOG)
    ? fs.readFileSync(state.VERIFY_MOCK_LOG, 'utf8')
    : '';
  const mockGrewAfterInvalid = mockAfterInvalid.length > mockBefore.length;

  // Invalid email format (email is optional but type=email must reject junk).
  await page.fill('#name', 'Verify Agent');
  await page.fill('#phone', '0900000000');
  await page.fill('#email', 'not-an-email');
  await page.fill('#message', 'Fake verification lead. Do not contact.');
  const invalidEmail = await page.evaluate(() => {
    const email = document.querySelector('#email');
    return {
      valid: email?.validity.valid ?? null,
      typeMismatch: email?.validity.typeMismatch ?? null,
      message: email?.validationMessage || '',
    };
  });
  await page.locator('#contact-form button[type="submit"]').click({ noWaitAfter: true });
  await page.waitForTimeout(400);
  const stillOnContactAfterBadEmail = new URL(page.url()).pathname === '/lien-he';
  await page.screenshot({ path: path.join(outDir, '03-contact-invalid-email.png'), fullPage: true });

  // Point the native form at the local mock. Do not change application source.
  await page.evaluate((mockUrl) => {
    const form = document.getElementById('contact-form');
    if (!form) throw new Error('#contact-form missing');
    form.setAttribute('action', `${mockUrl}/leads`);
    form.setAttribute('method', 'POST');
  }, state.VERIFY_MOCK_URL);

  const rewrittenAction = await page.locator('#contact-form').getAttribute('action');

  await page.fill('#name', 'Verify Agent');
  await page.fill('#phone', '0900000000');
  await page.fill('#email', 'verify-fake@example.invalid');
  await page.selectOption('#subject', 'tu-van');
  await page.fill('#message', 'Fake verification lead. Do not contact. Generated by verify-noithatminhphuc.');

  const mockCountBeforeValid = mockAfterInvalid.trim() ? mockAfterInvalid.trim().split('\n').length : 0;
  await page.locator('#contact-form button[type="submit"]').click();
  await page.waitForSelector('[data-testid="lead-mock-success"]', { timeout: 10000 });
  await page.screenshot({ path: path.join(outDir, '04-contact-valid-result.png'), fullPage: true });

  const successVisible = await page.locator('[data-testid="lead-mock-success"]').count();
  const mockAfterValid = fs.existsSync(state.VERIFY_MOCK_LOG)
    ? fs.readFileSync(state.VERIFY_MOCK_LOG, 'utf8')
    : '';
  const mockLines = mockAfterValid.trim() ? mockAfterValid.trim().split('\n').map((line) => JSON.parse(line)) : [];
  const lastLead = mockLines.at(-1) || null;
  const fakePayload =
    lastLead &&
    lastLead.body &&
    lastLead.body.name === 'Verify Agent' &&
    lastLead.body.phone === '0900000000' &&
    String(lastLead.body.message || '').includes('Fake verification lead');

  const checks = [
    {
      id: 'contact-status',
      ok: contactResponse !== null && contactResponse.status() === 200,
      detail: `GET /lien-he status ${contactResponse?.status()}`,
    },
    {
      id: 'form-present',
      ok: formInfo.present === true,
      detail: formInfo.present ? `action=${formInfo.action}` : 'missing #contact-form',
    },
    {
      id: 'form-hardcoded-formspree',
      ok: Boolean(formInfo.action && formInfo.action.includes('formspree.io')),
      detail: `observed action ${formInfo.action || '(none)'}. App has no Pancake CRM integration.`,
    },
    {
      id: 'invalid-required-blocked',
      ok: stillOnContactAfterInvalid && invalid.reportValid === false && !mockGrewAfterInvalid,
      detail: `stayed=${stillOnContactAfterInvalid} reportValid=${invalid.reportValid} mockGrew=${mockGrewAfterInvalid} message=${invalid.validationMessage}`,
    },
    {
      id: 'invalid-email-blocked',
      ok: stillOnContactAfterBadEmail && invalidEmail.typeMismatch === true,
      detail: `stayed=${stillOnContactAfterBadEmail} typeMismatch=${invalidEmail.typeMismatch} message=${invalidEmail.message}`,
    },
    {
      id: 'valid-rewritten-to-mock',
      ok: Boolean(rewrittenAction && rewrittenAction.startsWith(state.VERIFY_MOCK_URL)),
      detail: `action=${rewrittenAction}`,
    },
    {
      id: 'valid-mock-received-fake-lead',
      ok: mockLines.length > mockCountBeforeValid && fakePayload === true,
      detail: lastLead ? JSON.stringify(lastLead.body) : 'no mock payload',
    },
    {
      id: 'valid-success-visible',
      ok: successVisible > 0,
      detail: `mock success nodes=${successVisible} finalUrl=${page.url()}`,
    },
    {
      id: 'no-real-outbound',
      ok: collectors.blocked.length === 0,
      detail: collectors.blocked.join(', ') || 'none',
    },
    {
      id: 'no-page-errors',
      ok: collectors.pageErrors.length === 0,
      detail: collectors.pageErrors.join(' | ') || 'none',
    },
  ];

  const result = {
    feature: 'contact-form',
    passed: checks.every((check) => check.ok),
    formInfo,
    invalid,
    invalidEmail,
    lastLead,
    checks,
    consoleErrors: collectors.consoleErrors,
    pageErrors: collectors.pageErrors,
    failedResponses: collectors.failedResponses,
    blocked: collectors.blocked,
    finding:
      'A contact form exists at /lien-he as a native POST to https://formspree.io/f/placeholder. FORMSPREE_ENDPOINT in .env.example is unused. There is no Pancake CRM client. There is no in-page success/error UI; invalid data is HTML5 constraint validation, valid data leaves the origin.',
  };
  writeJson(path.join(outDir, 'result.json'), result);
  writeText(
    path.join(outDir, 'summary.txt'),
    [
      `feature=contact-form passed=${result.passed}`,
      ...checks.map((check) => `${check.ok ? 'PASS' : 'FAIL'} ${check.id}: ${check.detail}`),
      `FINDING ${result.finding}`,
    ].join('\n'),
  );
  return result;
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.feature || !['home-and-nav', 'contact-form'].includes(args.feature)) {
    throw new Error('Usage: node drive.mjs --state STATE.env --feature home-and-nav|contact-form');
  }
  const state = loadState(args.state);
  const outDir = path.join(state.VERIFY_EVIDENCE_DIR, args.feature);
  fs.mkdirSync(outDir, { recursive: true });

  const started = Date.now();
  const browser = await launchBrowser(args.headed);
  const context = await browser.newContext({ locale: 'vi-VN', viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const request = context.request;
  page.setDefaultTimeout(20000);

  let result;
  try {
    if (args.feature === 'home-and-nav') {
      result = await driveHomeAndNav(page, request, state, outDir);
    } else {
      result = await driveContactForm(page, request, state, outDir);
    }
  } catch (error) {
    result = {
      feature: args.feature,
      passed: false,
      harnessError: String(error?.stack || error),
    };
    writeJson(path.join(outDir, 'result.json'), result);
    writeText(path.join(outDir, 'summary.txt'), `feature=${args.feature} passed=false\nHARNESS ${result.harnessError}\n`);
    throw error;
  } finally {
    await browser.close();
  }

  result.durationMs = Date.now() - started;
  writeJson(path.join(outDir, 'result.json'), result);
  console.log(`VERIFY_DRIVE feature=${args.feature} passed=${result.passed} evidence=${outDir}`);
  process.exit(result.passed ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(2);
});
