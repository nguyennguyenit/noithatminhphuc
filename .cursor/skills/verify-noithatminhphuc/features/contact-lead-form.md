# Contact / lead form

A visitor asks for a quote in two places. The `/lien-he` form takes `Họ và tên`, `Số điện thoại / Zalo`, `Số lượng`, `Khu vực`, and `Ghi chú` and posts it to the lead endpoint (`FORMSPREE_ENDPOINT`). The `Nhận báo giá` dialog, opened from the header and from every product card, takes the same five fields plus the product name. A lead that never reaches a backend is a lost customer, so the proof is the request the backend would have received, captured by a local mock. Never use the real endpoint.

## Sub-features

- `contact-entry` (precondition): the header link `Liên hệ` opens `/lien-he/` with `form#contact-form` visible.
- `contact-action-configured` means the form `action` is a real configured endpoint, not a placeholder.
- `contact-invalid-empty` means an empty submit is blocked (`Họ và tên` valueMissing), no request is sent, and the user stays on `/lien-he`.
- `contact-missing-phone` means a submit without `Số điện thoại / Zalo` is blocked (valueMissing) and sends no request.
- `contact-missing-area` means `Khu vực` starts on the empty `Chọn khu vực` placeholder and a submit without an area is blocked (valueMissing) and sends no request.
- `contact-whitespace-only` (observation) checks whether spaces-only required fields are accepted and delivered.
- `contact-valid-submit` means a fake lead arrives at the mock as a `POST` with `name`, `phone`, `quantity`, `area` and `message` byte-identical.
- `contact-post-submit-page` (observation) shows what the browser displays after submit. It is the mock page, because the real Formspree thank-you page is not reachable offline.
- `quote-dialog-invalid-empty` means an empty dialog submit is blocked (`Họ và tên` and `Khu vực` valueMissing, the area starting empty) and the dialog stays open.
- `quote-dialog-valid-submit` means the dialog opened from the first product card on `/san-pham/` shows that card's title and delivers the five fields plus `product` equal to the title on the card.
- `no-real-lead-egress` means every lead-bound request was re-routed to the mock and none was blocked or sent elsewhere.
- `contact-console` means no JS console errors during the journey.

## How to get to it (user POV)

- From the header, choose `Liên hệ` (utility bar on desktop, `Menu` on mobile). The footer `Nhận báo giá` link and the product detail text link `Liên hệ` lead to the same form.
- The quote dialog opens from the header `Nhận báo giá` button, the hero `Nhận báo giá cho quán`, and every product card's `Nhận báo giá` button.

## Driving it with verify.mjs

Preconditions:

- `doctor` prints `ok mock-health`. The mock runs at `http://127.0.0.1:4378` and records to `<run>/mock/requests.jsonl`.
- Fake lead identity is `Khách Kiểm Thử <run-id>`, phone `0900000000`, quantity `20 ghế nhựa, 5 bàn tròn`, area `Hà Nội`, and message `[verify-noithatminhphuc <run-id>] Lead giả, không xử lý.`

- **Run the whole feature.** Run `node .cursor/skills/verify-noithatminhphuc/bin/verify.mjs drive contact-lead-form`. Results go to `<run>/contact-lead-form/result.json`, and every request the mock saw goes to `mock-requests.json`.
- **Open the form.** Starting at `/`, click `header` → `getByRole('link', { name: 'Liên hệ', exact: true })`. Proof is `01-contact-page.png`.
- **Empty submit.** Click `form#contact-form` → `getByRole('button', { name: 'Gửi yêu cầu báo giá' })` without filling anything. The mock request count is unchanged after 1.5s, and `Họ và tên` reports `validity.valueMissing`. Proof is `02-invalid-empty-submit.png`.
- **Missing phone.** Fill `Họ và tên` and `Ghi chú`, then submit. Expect `Số điện thoại / Zalo` valueMissing and no mock request. Proof is `03-missing-phone-submit.png`.
- **Missing area.** Fill `Số điện thoại / Zalo` too and submit with `Khu vực` untouched. Expect its value `""` at load, valueMissing, and no mock request. Proof is `03b-missing-area-submit.png`.
- **Whitespace only.** Fill three spaces into `Họ và tên` and `Số điện thoại / Zalo` and submit. The mock shows whether a blank lead was delivered. Proof is `04-whitespace-only-submit.png`.
- **Valid lead.** Fill all fields, `selectOption('Hà Nội')` on `Khu vực`, and click `Gửi yêu cầu báo giá`. Wait up to 10s for a mock entry whose `fields.message` equals the fake message, and compare every field. Proof is `05-valid-filled.png`, `06-valid-after-submit.png`, and `mock-requests.json`.
- **Quote dialog.** On `/san-pham/`, read the first product card's `h3` title and click its `Nhận báo giá` button. Submit the dialog empty (expect valueMissing, dialog still open), then fill it and submit. Expect one mock request with the five fields and `product` equal to the card title (the expectation never comes from the dialog's hidden input), and the dialog label showing the same title. Proof is `07-quote-dialog-filled.png`, `08-quote-dialog-after-submit.png`, and `network.json`.
- **Egress invariant.** Every `lead-rerouted-to-mock` entry in `network.json` has a mock entry with `originalUrl`. There are no `blocked-external` entries to Formspree or a CRM.

## Gotchas

- Both forms read `FORMSPREE_ENDPOINT` at request time (`src/lib/lead-endpoint.ts`). Launch pins it to the mock; without it the forms render disabled with a hotline message.
- Field lookups are scoped to their form (`form#contact-form`, `dialog#quote-dialog form`): both forms use the same labels, so an unscoped `getByLabel('Họ và tên')` is a strict-mode violation.
- The submit is a full-page `POST` navigation, not fetch. The browser context route intercepts it, so a server-side or `curl` submit would bypass the mock. Always submit through the page.
- Never point the browser at the real `formspree.io`; a configured id would create a real lead.
- `type="tel"` has no pattern, so the phone field accepts any text. Only `required` is enforced.
