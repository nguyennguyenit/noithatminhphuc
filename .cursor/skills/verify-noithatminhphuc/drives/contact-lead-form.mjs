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
  const submit = form.getByRole('button', { name: 'Gửi yêu cầu báo giá' });
  const field = (label) => form.getByLabel(label, { exact: true });

  // ---- entry: header "Liên hệ" -> /lien-he ---------------------------------
  await page.goto(`${BASE_URL}/`);
  await settle(page);
  await page.locator('header').getByRole('link', { name: 'Liên hệ', exact: true }).first().click();
  await settle(page);
  const entryShots = await capture(page, dir, '01-contact-page');
  const formVisible = await form.isVisible();
  checks.add({
    id: 'contact-entry', title: 'header "Liên hệ" opens /lien-he with the quote form',
    pass: lastDocStatus(rec) === 200 && new URL(page.url()).pathname === '/lien-he/' && formVisible,
    expected: '200 /lien-he/, form#contact-form visible', actual: { status: lastDocStatus(rec), path: new URL(page.url()).pathname, formVisible },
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
    expected: 'action = FORMSPREE_ENDPOINT (pinned to the mock by launch)',
    actual: { action, method }, evidence: entryShots.map(rel),
    repro: `curl -s ${BASE_URL}/lien-he | grep -o 'action="[^"]*"'`,
  });

  // ---- contact-invalid-empty ----------------------------------------------
  const baseline = (await mockRequests(request)).length;
  await submit.click();
  await sleep(1500);
  const emptyShots = await capture(page, dir, '02-invalid-empty-submit');
  const nameV = await validity(field('Họ và tên'));
  const afterEmpty = (await mockRequests(request)).length;
  checks.add({
    id: 'contact-invalid-empty', title: 'submitting the empty form is blocked and sends no lead',
    pass: afterEmpty === baseline && new URL(page.url()).pathname === '/lien-he/' && nameV.valueMissing,
    expected: '0 mock requests, stays on /lien-he/, "Họ và tên" valueMissing',
    actual: { mockRequestsDelta: afterEmpty - baseline, url: page.url(), name: nameV }, evidence: emptyShots.map(rel),
  });

  // ---- contact-missing-phone ----------------------------------------------
  await field('Họ và tên').fill(`Khách Kiểm Thử ${runId}`);
  await field('Ghi chú').fill(`[verify ${runId}] missing phone case`);
  await submit.click();
  await sleep(1500);
  const noPhoneShots = await capture(page, dir, '03-missing-phone-submit');
  const phoneV = await validity(field('Số điện thoại / Zalo'));
  const afterNoPhone = (await mockRequests(request)).length;
  checks.add({
    id: 'contact-missing-phone', title: 'a missing phone number blocks submit and sends no lead',
    pass: afterNoPhone === baseline && phoneV.valueMissing && new URL(page.url()).pathname === '/lien-he/',
    expected: '0 mock requests, "Số điện thoại / Zalo" valueMissing', actual: { mockRequestsDelta: afterNoPhone - baseline, phone: phoneV, url: page.url() },
    evidence: noPhoneShots.map(rel),
  });

  // ---- contact-missing-area -----------------------------------------------
  // "Khu vực" starts on the empty "Chọn khu vực" placeholder and is required: the form never
  // sends an area the customer did not pick.
  const areaStart = await field('Khu vực').inputValue();
  await field('Số điện thoại / Zalo').fill('0900000000');
  await submit.click();
  await sleep(1500);
  const noAreaShots = await capture(page, dir, '03b-missing-area-submit');
  const areaV = await validity(field('Khu vực'));
  const afterNoArea = (await mockRequests(request)).length;
  checks.add({
    id: 'contact-missing-area', title: 'the area select starts empty and blocks a submit until an area is picked',
    pass: areaStart === '' && areaV.valueMissing && afterNoArea === baseline && new URL(page.url()).pathname === '/lien-he/',
    expected: 'initial value "", "Khu vực" valueMissing, 0 mock requests', actual: { areaStart, area: areaV, mockRequestsDelta: afterNoArea - baseline, url: page.url() },
    evidence: noAreaShots.map(rel),
  });

  // ---- contact-invalid-whitespace (observation) ---------------------------
  await page.goto(`${BASE_URL}/lien-he/`);
  await settle(page);
  await field('Họ và tên').fill('   ');
  await field('Số điện thoại / Zalo').fill('   ');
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
    repro: `User path: ${BASE_URL}/lien-he/, type 3 spaces into Họ và tên and Số điện thoại / Zalo, click "Gửi yêu cầu báo giá"`,
  });

  // ---- contact-valid-submit -----------------------------------------------
  const lead = {
    name: `Khách Kiểm Thử ${runId}`,
    phone: '0900000000',
    quantity: '20 ghế nhựa, 5 bàn tròn',
    area: 'Hà Nội',
    message: `[verify-noithatminhphuc ${runId}] Lead giả, không xử lý.`,
  };
  await page.goto(`${BASE_URL}/lien-he/`);
  await settle(page);
  await field('Họ và tên').fill(lead.name);
  await field('Số điện thoại / Zalo').fill(lead.phone);
  await field('Số lượng').fill(lead.quantity);
  await field('Khu vực').selectOption(lead.area);
  await field('Ghi chú').fill(lead.message);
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

  // ---- quote dialog (lead capture on every page) --------------------------
  // Opened from the first product card on /san-pham: the expected `product` is the model title
  // the visitor sees on that card, never read back from the dialog's own hidden input.
  await page.goto(`${BASE_URL}/san-pham/`);
  await settle(page);
  const card = page.locator('main #product-grid [data-product-card]').first();
  const cardTitle = (await card.locator('h3').innerText().catch(() => '')).trim();
  await card.getByRole('button', { name: 'Nhận báo giá', exact: true }).click();
  const dialog = page.locator('dialog#quote-dialog');
  await dialog.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
  const dialogForm = dialog.locator('form');
  const dialogField = (label) => dialogForm.getByLabel(label, { exact: true });
  const dialogSubmit = dialogForm.getByRole('button', { name: 'Gửi yêu cầu báo giá' });
  const qBefore = (await mockRequests(request)).length;
  await dialogSubmit.click();
  await sleep(1000);
  const qEmptyV = await validity(dialogField('Họ và tên'));
  const qAreaStart = await dialogField('Khu vực').inputValue();
  const qAreaV = await validity(dialogField('Khu vực'));
  checks.add({
    id: 'quote-dialog-invalid-empty', title: 'quote dialog blocks an empty submit',
    pass: qEmptyV.valueMissing && qAreaStart === '' && qAreaV.valueMissing && (await mockRequests(request)).length === qBefore && (await dialog.isVisible()),
    expected: 'name and area valueMissing (area starts empty), dialog stays open, no lead', actual: { validity: qEmptyV, areaStart: qAreaStart, area: qAreaV, url: page.url() }, evidence: [],
  });
  const quote = {
    name: `Khách Báo Giá ${runId}`,
    phone: '0900000000',
    quantity: '12',
    area: 'TP. Hồ Chí Minh',
    message: `[verify-noithatminhphuc ${runId}] Báo giá giả, không xử lý.`,
    product: cardTitle,
  };
  const dialogLabel = (await dialog.locator('[data-quote-product-label]').innerText().catch(() => '')).trim();
  await dialogField('Họ và tên').fill(quote.name);
  await dialogField('Số điện thoại / Zalo').fill(quote.phone);
  await dialogField('Số lượng').fill(quote.quantity);
  await dialogField('Khu vực').selectOption(quote.area);
  await dialogField('Ghi chú').fill(quote.message);
  const qFilled = await capture(page, dir, '07-quote-dialog-filled');
  await dialogSubmit.click();
  const qHit = await waitForMock(request, (r) => r.fields?.message === quote.message);
  await settle(page);
  const qShots = await capture(page, dir, '08-quote-dialog-after-submit');
  const qMatch = qHit && Boolean(quote.product) && dialogLabel === quote.product && Object.entries(quote).every(([k, v]) => qHit.fields[k] === v);
  checks.add({
    id: 'quote-dialog-valid-submit', title: 'quote dialog opened from a product card delivers name, phone, quantity, area, note and that product',
    pass: Boolean(qMatch) && qHit.method === 'POST',
    expected: { method: 'POST', fields: quote, dialogLabel: quote.product },
    actual: qHit ? { method: qHit.method, originalUrl: qHit.originalUrl, fields: qHit.fields, dialogLabel } : { request: 'no request reached the mock in 10s', dialogLabel },
    evidence: [...qFilled.map(rel), ...qShots.map(rel), 'mock-requests.json', 'network.json'],
    repro: `User path: ${BASE_URL}/san-pham/ -> first product card "Nhận báo giá" -> fill the dialog -> click "Gửi yêu cầu báo giá"`,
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
