---
name: verify-noithatminhphuc
description: "Verify the Nội Thất Minh Phúc Astro storefront in a real browser: launch a loopback-only dev server, doctor that it is this run's instance, drive home/nav and the contact form like a user, and keep screenshots plus logs. Use when proving UI behavior, checking internal-link 404s, or submitting fake leads without touching Formspree, Pancake CRM, Vercel, or real secrets."
---

# Verify Nội Thất Minh Phúc

This skill is for a later agent that has never seen the app. The user-facing surface is the **Astro storefront** at `src/pages/` (Vietnamese furniture site, Sanity CMS, Vercel in production). Sanity Studio is mounted at `/studio` but is not the primary surface. There is no Playwright/Cypress harness in the app; verification ships its own helpers under this skill.

Do not modify application code. Do not deploy. Do not touch Vercel settings or real env vars/secrets. Do not submit leads to Formspree, Pancake CRM, or any live inbox. Fake data only.

## Interview (what this repo actually is)

- **Surface:** public website. Primary routes: `/`, `/san-pham`, `/san-pham/[category]`, `/san-pham/[category]/[slug]`, `/blog`, `/blog/[slug]`, `/lien-he`. Header also links `/bo-suu-tap` and `/gio-hang`, which have no `src/pages` files.
- **Run:** `pnpm install` then `pnpm dev` (Astro 5, default `localhost:4321`). Homepage, product, and blog pages set `prerender = false` and fetch Sanity at request time.
- **Env:** `.env.example` lists `PUBLIC_SANITY_PROJECT_ID`, `PUBLIC_SANITY_DATASET`, `PUBLIC_SANITY_API_VERSION`, `FORMSPREE_ENDPOINT`, `PUBLIC_SITE_URL`. Runtime Sanity config is **hardcoded** to project `pwmuz9sx` / dataset `production` in `astro.config.mjs` and `src/lib/sanity.ts`. The contact form action is **hardcoded** to `https://formspree.io/f/placeholder` in `src/pages/lien-he.astro`; `FORMSPREE_ENDPOINT` is unused. There is **no Pancake CRM client** in this repo.
- **Drive:** `helpers/drive.mjs` (Playwright). Prefer system Chrome (`channel: "chrome"`), fall back to Playwright Chromium.
- **Observe:** HTTP status, HTML brand text, screenshots, console/page errors, mock lead JSONL, helper exit codes.
- **Isolate:** bind `127.0.0.1` and pick a free port if `4321` is taken. Never attach to a server this run did not start. Two runs may share a machine if they use different ports.

## Launch

From the repo root:

```bash
chmod +x .cursor/skills/verify-noithatminhphuc/helpers/*.sh
.cursor/skills/verify-noithatminhphuc/helpers/launch.sh
```

`launch.sh` does all of the following. Do not skip ahead to `pnpm dev` on a shared `:4321`.

1. Creates `/tmp/verify-noithatminhphuc/<run-id>/` for process state and `.cursor/skills/verify-noithatminhphuc/evidence/<run-id>/` for proof.
2. Installs storefront deps with `pnpm install --frozen-lockfile` if `node_modules/` is missing, and helper deps in `helpers/` if needed.
3. Exports placeholders only: `PUBLIC_SITE_URL=http://127.0.0.1:<port>`, `PUBLIC_SANITY_PROJECT_ID=pwmuz9sx`, `PUBLIC_SANITY_DATASET=production`, `FORMSPREE_ENDPOINT=http://127.0.0.1:<mock>/leads`. It unsets `SANITY_TOKEN`, `FORMSPREE_API_KEY`, `PANCAKE_*`. It never copies a production `.env`.
4. Starts `helpers/mock-leads.mjs` on loopback (this is the only outbound-lead stand-in).
5. Starts `pnpm exec astro dev --host 127.0.0.1 --port <port> --strictPort` (not `pnpm run dev -- …`, which leaves an extra `--` that Astro ignores).
6. Waits until `GET /` is HTTP 200 **and** the HTML contains `Minh Phúc` (allow up to 20s per request; Sanity-backed pages often take 2–8s). A listening port without that body is not ready.

Ready line (must appear):

```text
VERIFY_READY url=http://127.0.0.1:<port> pid=<pid> mock=http://127.0.0.1:<mock> run=<run-id>
VERIFY_STATE=/tmp/verify-noithatminhphuc/<run-id>/state.env
```

Export `VERIFY_STATE` from that output. Every later command takes that file. If launch fails, run Cleanup before retrying.

Usable vs merely up: homepage sections call `sanityFetch` without try/catch. If Sanity throws, `/` can 500 even though Astro started. Doctor will refuse that instance.

## Doctor

```bash
.cursor/skills/verify-noithatminhphuc/helpers/doctor.sh "$VERIFY_STATE"
```

Exit `0` means drive. Exit `1` means unusable — do not click around a foreign or broken server.

Doctor confirms, read-only:

- The saved `VERIFY_DEV_PID` is alive and its command line is this run's `pnpm dev`.
- TCP `<port>` is owned by that pid or a child. If another process holds the port, fail.
- Lead mock pid is alive and `GET <mock>/health` contains `verify-lead-mock`.
- `GET /` is 200 with brand text `Minh Phúc`.
- `GET /lien-he` is 200.
- Sanity `https://pwmuz9sx.api.sanity.io/v2024-01-01/data/query/production` is probed. Unreachable Sanity is a **warning** (homepage has in-file fallbacks) unless `/` itself failed.
- Warns if `.env` / `.env.local` exists so Astro might load extra values. Drive still rewrites the form to the mock and blocks Formspree/Pancake hosts.

Write-up lands at `$VERIFY_EVIDENCE_DIR/doctor.txt`.

## Drive

Feature recipes live in `features/`. Read `features/README.md`, then the feature file. Start from `/` unless the feature says otherwise.

```bash
node .cursor/skills/verify-noithatminhphuc/helpers/drive.mjs --state "$VERIFY_STATE" --feature home-and-nav
node .cursor/skills/verify-noithatminhphuc/helpers/drive.mjs --state "$VERIFY_STATE" --feature contact-form
```

Stable handles (from this repo, not examples):

| Handle | Where |
| --- | --- |
| Header logo link `a[href="/"]` with alt `Nội Thất Minh Phúc` | `src/components/layout/Header.astro` |
| Desktop nav `Sản phẩm` `/san-pham`, `Bộ sưu tập` `/bo-suu-tap`, `Blog` `/blog`, `Liên hệ` `/lien-he` | same |
| Category dropdown `/san-pham/ghe`, `/ban`, `/tu`, `/giuong`, `/phu-kien` | same |
| Cart `a[href="/gio-hang"]` `aria-label="Giỏ hàng"` | same |
| Mobile toggle `#mobile-menu-toggle` / `#mobile-menu` | same |
| Contact form `#contact-form` | `src/pages/lien-he.astro` |
| Fields `#name` (required), `#phone` (required), `#email` (optional), `#subject`, `#message` (required) | same |
| Submit button text `Gửi tin nhắn` | same |
| Footer newsletter `form[data-formspree-placeholder="true"]` (no `action`) | `src/components/layout/Footer.astro` |

Rules:

- Prefer those ids, names, and visible labels. Do not use click coordinates.
- Exercise the real form and real anchors. Do not POST via `curl` as a substitute for the contact journey.
- Before any valid submit, `drive.mjs` rewrites `#contact-form` `action` to `$VERIFY_MOCK_URL/leads` in the live page only, and aborts requests to `formspree.io`, `pancake.vn`, and `pages.fm`.
- Fake lead only: name `Verify Agent`, phone `0900000000`, email `verify-fake@example.invalid`, message starting with `Fake verification lead. Do not contact.`
- Do not treat a skipped entry point as verified through a different path.

Full loop (launch, doctor, both first features, cleanup, evidence check):

```bash
.cursor/skills/verify-noithatminhphuc/helpers/prove.sh
```

## Evidence

Proof root: `.cursor/skills/verify-noithatminhphuc/evidence/<run-id>/`. Cleanup must not delete it.

| Artifact | Meaning |
| --- | --- |
| `launch.txt` | helper stdout, includes `VERIFY_READY` |
| `doctor.txt` | PASS/WARN/FAIL lines and `USABLE`/`UNUSABLE` |
| `home-and-nav/01-home-desktop.png` | full-page home before nav clicks |
| `home-and-nav/02-home-mobile-menu.png` | mobile menu open |
| `home-and-nav/03-nav-*.png` | each primary nav target after click |
| `home-and-nav/internal-links.json` | every in-page internal `href` and HTTP result |
| `home-and-nav/result.json` and `summary.txt` | checks, console errors, 404s, exit-facing `passed` |
| `contact-form/01-contact-empty.png` | form before input |
| `contact-form/02-contact-invalid.png` | required fields empty after submit |
| `contact-form/03-contact-invalid-email.png` | `type=email` mismatch |
| `contact-form/04-contact-valid-result.png` | mock thank-you after valid submit |
| `contact-form/form-info.json` | observed `action` / fields |
| `mock-leads.jsonl` | side effect: the mock actually received the fake lead |
| `prove-summary.txt` | helper exit codes and duration |

Proof standards:

- Drive the real UI, not Sanity queries or test-only URLs.
- Capture before and after (empty form, invalid, success), not only the last screenshot.
- For leads, the mock JSONL is the side-effect proof. A thank-you screenshot without a new JSONL line is not enough.
- Mocks are only for the Formspree/CRM boundary. Do not mock `/`, `/lien-he`, or Sanity just to make assertions green.
- Helper exit codes: `0` feature passed, `1` feature assertions failed (record as product bugs), `2` harness crashed.

## Cleanup

```bash
.cursor/skills/verify-noithatminhphuc/helpers/cleanup.sh "$VERIFY_STATE"
```

Kills only `VERIFY_DEV_PID` and `VERIFY_MOCK_PID` and their child processes. Never `pkill -f astro`, `pkill node`, or anything keyed by process name. Leaves evidence on disk. After cleanup, `ls` the evidence directory and fail if `result.json` files vanished.

## Helpers

All paths relative to the repo root. Scripts are bash/node; `chmod +x` the `.sh` files if git dropped the bit.

| Helper | Invocation |
| --- | --- |
| `helpers/launch.sh` | starts mock + Astro, prints `VERIFY_STATE=` |
| `helpers/doctor.sh "$VERIFY_STATE"` | read-only usability check |
| `helpers/drive.mjs --state "$VERIFY_STATE" --feature home-and-nav` | home + internal links |
| `helpers/drive.mjs --state "$VERIFY_STATE" --feature contact-form` | invalid + valid fake lead |
| `helpers/mock-leads.mjs` | started by launch; do not point a browser at Formspree |
| `helpers/cleanup.sh "$VERIFY_STATE"` | stop this run only |
| `helpers/prove.sh` | full generator proof loop |

`helpers/package.json` is verification-only Playwright. It is not an app dependency.

## Feature map

Index: `features/README.md`. First two features are mandatory for a baseline proof. Product catalog and blog are seeded so later runs can cover them; do not claim they passed if you only drove home.

When the app changes, keep this map honest with `/maintain-verification-skill`.
