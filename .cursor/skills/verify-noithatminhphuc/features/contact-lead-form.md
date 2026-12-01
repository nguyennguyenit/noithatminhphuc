# Contact / lead form

A visitor leaves a lead in two places. The `/lien-he` contact form takes `Họ tên`, `Số điện thoại`, `Email`, `Chủ đề`, and `Nội dung` and posts it to Formspree. The footer form `Đăng ký nhận tin` on every page takes an email for the newsletter. A lead that never reaches a backend is a lost customer, so the proof is the request the backend would have received, captured by a local mock. Never use the real endpoint.

## Sub-features

- `contact-entry` (precondition): the home CTA `Liên hệ tư vấn` opens `/lien-he` with `form#contact-form` visible.
- `contact-action-configured` means the form `action` is a real configured endpoint, not `https://formspree.io/f/placeholder`.
- `contact-invalid-empty` means an empty submit is blocked (`Họ tên` valueMissing), no request is sent, and the user stays on `/lien-he`.
- `contact-invalid-email` means `khong-phai-email` in `Email` blocks the submit (typeMismatch) and sends no request.
- `contact-whitespace-only` (observation) checks whether spaces-only required fields are accepted and delivered.
- `contact-valid-submit` means a fake lead arrives at the mock as a `POST` with all five fields byte-identical.
- `contact-post-submit-page` (observation) shows what the browser displays after submit. It is the mock page, because the real Formspree thank-you page is not reachable offline.
- `newsletter-invalid-empty` means an empty footer email is blocked.
- `newsletter-valid-submit` means a footer email reaches a lead endpoint.
- `no-real-lead-egress` means every lead-bound request was re-routed to the mock and none was blocked or sent elsewhere.
- `contact-console` means no JS console errors during the journey.

## How to get to it (user POV)

- From the home hero, choose `Liên hệ tư vấn`.
- From the header, choose `Liên hệ` (desktop or mobile menu). The footer `Liên hệ` link and the product detail CTA `Liên hệ` lead to the same form.
- The newsletter form is in the footer of every page, under `Đăng ký nhận tin`: textbox placeholder `Email của bạn`, button `Đăng ký`.

## Driving it with verify.mjs

Preconditions:

- `doctor` prints `ok mock-health`. The mock runs at `http://127.0.0.1:4378` and records to `<run>/mock/requests.jsonl`.
- Fake lead identity is `Khách Kiểm Thử <run-id>`, phone `0900000000`, email `verify+<run-id>@example.invalid`, subject `bao-gia`, and message `[verify-noithatminhphuc <run-id>] Lead giả, không xử lý.`

- **Run the whole feature.** Run `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs drive contact-lead-form`. Results go to `<run>/contact-lead-form/result.json`, and every request the mock saw goes to `mock-requests.json`.
- **Open the form.** Starting at `/`, click `getByRole('link', { name: 'Liên hệ tư vấn', exact: true })`. Proof is `01-contact-page.png`.
- **Empty submit.** Click `form#contact-form` → `getByRole('button', { name: 'Gửi tin nhắn' })` without filling anything. The mock request count is unchanged after 1.5s, and `getByLabel('Họ tên')` reports `validity.valueMissing`. Proof is `02-invalid-empty-submit.png`.
- **Bad email.** Fill `getByLabel('Họ tên')`, `getByLabel('Số điện thoại')`, `getByLabel('Nội dung')`, and set `getByLabel('Email')` to `khong-phai-email`, then submit. Expect `validity.typeMismatch` and no mock request. Proof is `03-invalid-email-submit.png`.
- **Whitespace only.** Fill three spaces into the required fields and submit. The mock shows whether a blank lead was delivered. Proof is `04-whitespace-only-submit.png`.
- **Valid lead.** Fill all fields, `selectOption('bao-gia')` on `Chủ đề`, and click `Gửi tin nhắn`. Wait up to 10s for a mock entry whose `fields.message` equals the fake message, and compare every field. `originalUrl` in the entry shows where a real browser would have posted. Proof is `05-valid-filled.png`, `06-valid-after-submit.png`, and `mock-requests.json`.
- **Newsletter.** On `/`, inside `footer form`, click `Đăng ký` empty (expect valueMissing), then fill `verify+news-<run-id>@example.invalid` and click again. Expect one mock request containing that email. Proof is `07-newsletter-filled.png`, `08-newsletter-after-submit.png`, and `network.json`.
- **Egress invariant.** Every `lead-rerouted-to-mock` entry in `network.json` has a mock entry with `originalUrl`. There are no `blocked-external` entries to Formspree or a CRM.

## Gotchas

- The form `action` is hardcoded in `src/pages/lien-he.astro`. `FORMSPREE_ENDPOINT` (from `.env.example`) is never read by the source, so setting it changes nothing. Launch still pins it to the mock so a future reader of the variable cannot leak.
- The submit is a full-page `POST` navigation, not fetch. The browser context route intercepts it, so a server-side or `curl` submit would bypass the mock. Always submit through the page.
- Never point the browser at the real `formspree.io`. The `placeholder` form id would only produce a Formspree error page, and a configured id would create a real lead.
- The footer form has no `action` or `method`, so a submit does `GET /?email=...` on the current page. The email ends up in the URL and in server and analytics logs, and no lead request is ever made.
- `type="tel"` has no pattern, so the phone field accepts any text. Only `required` is enforced.
- The page also contains the footer `Email của bạn` textbox. Use `getByLabel('Email')`, which only matches the contact form's labelled input, not a placeholder match.
