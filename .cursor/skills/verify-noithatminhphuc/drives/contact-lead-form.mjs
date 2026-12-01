// Feature: contact / lead capture (see features/contact-lead-form.md).
// Every lead submit is re-routed to the local mock by the context egress
// policy; leads are fake and tagged with the run id.
import path from 'node:path';
import { Checks } from '../lib/checks.mjs';
import { newContext, observe, capture, settle, lastDocStatus, jsConsoleErrors } from '../lib/browser.mjs';
import { BASE_URL, MOCK_URL, writeJson } from '../lib/config.mjs';
import { sleep } from '../lib/procs.mjs';

export const FEATURE = 'contact-lead-form';

async function mockRequests(request) {
  const r = await request.get(`${MOCK_URL}/__requests`);
  return r.json();
}

async function waitForMock(request, predicate, ms = 10000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const hit = (await mockRequests(request)).find(predicate);
    if (hit) return hit;
    await sleep(250);
  }
  return null;
}

const validity = (loc) => loc.evaluate((el) => ({
  valid: el.validity.valid, valueMissing: el.validity.valueMissing, typeMismatch: el.validity.typeMismatch, message: el.validationMessage,
}));

export async function run({ browser, dir, netlog, request, runId }) {
  const checks = new Checks(FEATURE);
  const rel = (f) => path.relative(dir, f);
  const ctx = await newContext(browser, { netlog });
  const page = await ctx.newPage();
  const rec = observe(page, 'contact');
  const form = page.locator('form#contact-form');
  const submit = form.getByRole('button', { name: 'Gửi tin nhắn' });

  // ---- entry: home CTA -> /lien-he ----------------------------------------
  await page.goto(`${BASE_URL}/`);
  await settle(page);
  await page.getByRole('link', { name: 'Liên hệ tư vấn', exact: true }).first().click();
  await settle(page);
  const entryShots = await capture(page, dir, '01-contact-page');
  const formVisible = await form.isVisible();
  checks.add({
    id: 'contact-entry', title: 'home CTA "Liên hệ tư vấn" opens /lien-he with the contact form',
    pass: lastDocStatus(rec) === 200 && new URL(page.url()).pathname === '/lien-he' && formVisible,
    expected: '200 /lien-he, form#contact-form visible', actual: { status: lastDocStatus(rec), path: new URL(page.url()).pathname, formVisible },
    evidence: entryShots.map(rel), severity: 'precondition',
  });
  if (!formVisible) {
    await ctx.close();
    return checks;
  }

  // ---- contact-action: where would a real lead go? -------------------------
  const action = await form.getAttribute('action');
  const method = await form.getAttribute('method');
  checks.add({
    id: 'contact-action-configured', title: 'contact form posts to a configured lead endpoint (not a placeholder)',
    pass: Boolean(action) && !/placeholder/i.test(action),
    expected: 'action = the deployed Formspree form id (FORMSPREE_ENDPOINT from .env.example)',
    actual: { action, method }, evidence: entryShots.map(rel),
    repro: `curl -s ${BASE_URL}/lien-he | grep -o 'action="[^"]*"'  # also: grep -rn FORMSPREE_ENDPOINT src  -> no hits; the env var is never read`,
  });

  // ---- contact-invalid-empty ----------------------------------------------
  const baseline = (await mockRequests(request)).length;
  await submit.click();
  await sleep(1500);
  const emptyShots = await capture(page, dir, '02-invalid-empty-submit');
  const nameV = await validity(page.getByLabel('Họ tên'));
  const afterEmpty = (await mockRequests(request)).length;
  checks.add({
    id: 'contact-invalid-empty', title: 'submitting the empty form is blocked and sends no lead',
    pass: afterEmpty === baseline && new URL(page.url()).pathname === '/lien-he' && nameV.valueMissing,
    expected: '0 mock requests, stays on /lien-he, "Họ tên" valueMissing',
    actual: { mockRequestsDelta: afterEmpty - baseline, url: page.url(), name: nameV }, evidence: emptyShots.map(rel),
  });

  // ---- contact-invalid-email ----------------------------------------------
  await page.getByLabel('Họ tên').fill(`Khách Kiểm Thử ${runId}`);
  await page.getByLabel('Số điện thoại').fill('0900000000');
  await page.getByLabel('Email').fill('khong-phai-email');
  await page.getByLabel('Nội dung').fill(`[verify ${runId}] invalid email case`);
  await submit.click();
  await sleep(1500);
  const badEmailShots = await capture(page, dir, '03-invalid-email-submit');
  const emailV = await validity(page.getByLabel('Email'));
  const afterBad = (await mockRequests(request)).length;
  checks.add({
    id: 'contact-invalid-email', title: 'a malformed email blocks submit and sends no lead',
    pass: afterBad === baseline && emailV.typeMismatch && new URL(page.url()).pathname === '/lien-he',
    expected: '0 mock requests, Email typeMismatch', actual: { mockRequestsDelta: afterBad - baseline, email: emailV, url: page.url() },
    evidence: badEmailShots.map(rel),
  });

  // ---- contact-invalid-whitespace (observation) ---------------------------
  // Required fields filled with spaces only: browsers accept them. Recorded,
  // with the mock proving whether a blank lead would be delivered.
  await page.goto(`${BASE_URL}/lien-he`);
  await settle(page);
  await page.getByLabel('Họ tên').fill('   ');
  await page.getByLabel('Số điện thoại').fill('   ');
  await page.getByLabel('Nội dung').fill('   ');
  const wsBefore = (await mockRequests(request)).length;
  await submit.click();
  await sleep(2000);
  const wsAfter = await mockRequests(request);
  const wsShots = await capture(page, dir, '04-whitespace-only-submit');
  checks.add({
    id: 'contact-whitespace-only', title: 'whitespace-only required fields are rejected client-side',
    pass: wsAfter.length === wsBefore, severity: 'observation',
    expected: 'no lead delivered', actual: { mockRequestsDelta: wsAfter.length - wsBefore, delivered: wsAfter.slice(wsBefore).map((r) => r.fields) },
    evidence: [...wsShots.map(rel), 'mock-requests.json'],
    repro: `User path: ${BASE_URL}/lien-he, type 3 spaces into Họ tên, Số điện thoại, Nội dung, click "Gửi tin nhắn"`,
  });

  // ---- contact-valid-submit -----------------------------------------------
  const lead = {
    name: `Khách Kiểm Thử ${runId}`,
    phone: '0900000000',
    email: `verify+${runId}@example.invalid`,
    subject: 'bao-gia',
    message: `[verify-noithatminhphuc ${runId}] Lead giả, không xử lý.`,
  };
  await page.goto(`${BASE_URL}/lien-he`);
  await settle(page);
  await page.getByLabel('Họ tên').fill(lead.name);
  await page.getByLabel('Số điện thoại').fill(lead.phone);
  await page.getByLabel('Email').fill(lead.email);
  await page.getByLabel('Chủ đề').selectOption(lead.subject);
  await page.getByLabel('Nội dung').fill(lead.message);
  const filledShots = await capture(page, dir, '05-valid-filled');
  const docsBefore = rec.documents.length;
  await submit.click();
  const hit = await waitForMock(request, (r) => r.fields?.message === lead.message);
  await settle(page);
  const afterShots = await capture(page, dir, '06-valid-after-submit');
  const fieldsMatch = hit && Object.entries(lead).every(([k, v]) => hit.fields[k] === v);
  checks.add({
    id: 'contact-valid-submit', title: 'a valid fake lead is delivered with every field intact',
    pass: Boolean(fieldsMatch) && hit.method === 'POST',
    expected: { method: 'POST', fields: lead }, actual: hit ? { method: hit.method, originalUrl: hit.originalUrl, fields: hit.fields } : 'no request reached the mock in 10s',
    evidence: [...filledShots.map(rel), ...afterShots.map(rel), 'mock-requests.json'],
  });
  checks.add({
    id: 'contact-post-submit-page', title: 'after submit the browser shows the lead endpoint response (mocked)',
    pass: Boolean(hit) && rec.documents.length > docsBefore && /MOCK lead endpoint/.test(await page.content()),
    severity: 'observation',
    expected: 'navigation to the form action; real Formspree thank-you page cannot be verified offline',
    actual: { url: page.url(), documents: rec.documents.slice(docsBefore) }, evidence: afterShots.map(rel),
  });

  // ---- footer newsletter (lead capture on every page) ---------------------
  await page.goto(`${BASE_URL}/`);
  await settle(page);
  const news = page.locator('footer form');
  const newsEmail = news.getByPlaceholder('Email của bạn');
  const newsBtn = news.getByRole('button', { name: 'Đăng ký' });
  const nBefore = (await mockRequests(request)).length;
  await newsBtn.click();
  await sleep(1000);
  const nEmptyV = await validity(newsEmail);
  checks.add({
    id: 'newsletter-invalid-empty', title: 'footer newsletter blocks an empty email',
    pass: nEmptyV.valueMissing && (await mockRequests(request)).length === nBefore && new URL(page.url()).search === '',
    expected: 'valueMissing, no navigation, no lead', actual: { validity: nEmptyV, url: page.url() }, evidence: [],
  });
  const newsAddr = `verify+news-${runId}@example.invalid`;
  await newsEmail.fill(newsAddr);
  const nFilled = await capture(page, dir, '07-newsletter-filled');
  const nDocs = rec.documents.length;
  await newsBtn.click();
  await settle(page);
  await sleep(1500);
  const nAfter = await mockRequests(request);
  const nShots = await capture(page, dir, '08-newsletter-after-submit');
  const delivered = nAfter.slice(nBefore).filter((r) => JSON.stringify(r.fields).includes(newsAddr));
  checks.add({
    id: 'newsletter-valid-submit', title: 'footer newsletter delivers the subscriber email to a lead endpoint',
    pass: delivered.length > 0,
    expected: '1 lead request containing the email (any Formspree/CRM endpoint)',
    actual: { leadRequests: delivered.length, landedUrl: page.url(), documents: rec.documents.slice(nDocs) },
    evidence: [...nFilled.map(rel), ...nShots.map(rel), 'mock-requests.json', 'network.json'],
    repro: `User path: ${BASE_URL}/ -> footer "Đăng ký nhận tin" -> type an email -> click "Đăng ký". Browser does GET ${BASE_URL}/?email=... ; no lead request is made. Source: footer <form> has no action/method.`,
  });

  // ---- egress invariant ----------------------------------------------------
  const allMock = await mockRequests(request);
  writeJson(path.join(dir, 'mock-requests.json'), allMock);
  writeJson(path.join(dir, 'console-contact.json'), rec);
  const leadBlocked = netlog.filter((n) => n.kind === 'blocked-external' && /formspree|pancake|crm/i.test(n.url));
  const rerouted = netlog.filter((n) => n.kind === 'lead-rerouted-to-mock');
  checks.add({
    id: 'no-real-lead-egress', title: 'every lead-bound request was answered by the local mock',
    pass: leadBlocked.length === 0 && rerouted.length === allMock.filter((r) => r.originalUrl).length,
    expected: 'rerouted count == mock requests with originalUrl; 0 lead requests left the machine',
    actual: { rerouted: rerouted.length, mockWithOriginalUrl: allMock.filter((r) => r.originalUrl).length, leadBlocked },
    evidence: ['mock-requests.json', 'network.json'],
  });
  const consoleErr = jsConsoleErrors(rec);
  checks.add({
    id: 'contact-console', title: 'contact journey logs no console errors or uncaught exceptions',
    pass: consoleErr.length === 0 && rec.pageErrors.length === 0, expected: 'none', actual: { consoleErr, pageErrors: rec.pageErrors },
    evidence: ['console-contact.json'],
  });
  await ctx.close();
  return checks;
}
