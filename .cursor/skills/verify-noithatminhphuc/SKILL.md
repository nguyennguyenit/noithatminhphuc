---
name: verify-noithatminhphuc
description: "Drive the Nội Thất Minh Phúc storefront (Astro + Sanity, web UI) the way a shopper does and capture proof: launch astro dev on 127.0.0.1:4377 with a local mock lead endpoint, run Playwright journeys for home/navigation, the contact and newsletter lead forms, and the product catalog, and collect screenshots, ARIA snapshots, HTTP/console logs, and the requests the mock received. Use when you must prove a page, link, or form in this repo works (or find out that it doesn't), before or after changing src/, or when asked to verify noithatminhphuc."
---

# verify-noithatminhphuc

Primary surface: the public website (Astro 5 `astro dev`, server-rendered pages fetching the public Sanity dataset `pwmuz9sx/production`). Other surfaces: Sanity Studio at `/studio`, which is admin-only, needs a login, and is not driven. There is no CLI or API.

The harness is a Node CLI with its own package (Playwright 1.59.1 ↔ chromium-1217). It is not an app dependency. Set this from the repo root:

```bash
V=.cursor/skills/verify-noithatminhphuc
```

One command proves everything (launch → doctor → drive all features → `pnpm run check` → cleanup):

```bash
VERIFY_EVIDENCE_DIR=/abs/path/for/evidence node $V/bin/verify.mjs prove
# exit 0 = every drive passed AND `pnpm run check` passed (or VERIFY_SKIP_STATIC=1)
# exit 1 = harness ran fully and a drive or static-check failed
# exit 2 = harness/launch error
# exit 3 = refused (port busy / another instance is recorded). Does not stop that instance.
```

The feature map in `$V/features/README.md` is the source of truth for what each drive covers. Read it before adding or changing a journey.

## Launch

```bash
node $V/bin/verify.mjs launch
```

- Installs missing dependencies first. A missing `node_modules/.bin/astro` triggers `pnpm install --frozen-lockfile` (the repo's documented install). A missing `$V/node_modules/playwright` triggers `npm ci` in `$V`.
- Starts the mock lead server, `node $V/lib/mock-lead-server.mjs --port 4378 --log <run>/mock/requests.jsonl`.
- Starts the site with `pnpm exec astro dev --host 127.0.0.1 --port 4377` (the repo's `dev` script). It runs with `FORMSPREE_ENDPOINT=http://127.0.0.1:4378/f/verify`, `ASTRO_TELEMETRY_DISABLED=1`, and `BROWSER=none`.
- No `.env` is needed. The Sanity project/dataset are hardcoded in `astro.config.mjs` and `src/lib/sanity.ts`, and `FORMSPREE_ENDPOINT` is never read by the source.
- Ready means all of these hold:
  - the log `<run>/logs/astro-dev.log` contains `watching for file changes`;
  - the listener on 4377 is a descendant of the PID we spawned;
  - the mock answers `/__health`;
  - `GET /` returns 200 with `<title>Nội Thất Minh Phúc</title>`, which proves the Sanity fetch rendered.

  The timeout is 120s; ready is typically about 7s.
- Records PIDs, ports, git SHA, a per-process `launchToken`, and the evidence dir in `$V/.state/instance-4377.json`. Later commands read this file. `prove` passes `VERIFY_LAUNCH_TOKEN` to the children it spawns; cleanup from `prove` is a no-op (exit 3, processes left alone) unless that token matches.
- Refuses (exit 3) when 4377/4378 already has a listener or a recorded instance is still alive. `prove` that hits this case also exits 3 and does **not** run cleanup, even if `VERIFY_RUN_ID` matches the live session. Cleanup runs only when this process's launch wrote a matching `launchToken` into the state file. Override with `VERIFY_PORT=<p> VERIFY_MOCK_PORT=<p>` to run a second, isolated instance. Two instances can run side by side on different ports because each keeps its own state file. Nothing is written to the app's data, because the site is read-only against Sanity.
- Default `runId` is `YYYYMMDD-HHMMSSmmm-<pid>-<rand>` so two proves in the same second cannot collide.
- There is no seed step. Content is the live public dataset. At map time it held 1 category, 1 product, 0 posts, and 0 testimonials, and several sections render hardcoded demo items.

## Doctor

```bash
node $V/bin/verify.mjs doctor   # read-only; exit 0 = worth driving, 2 = do not drive
```

Doctor checks that:

- the state file exists and the astro and mock PIDs are alive;
- ports 4377/4378 are owned by our process trees;
- `/` renders the site title and the mock health check reports `verify-noithatminhphuc-mock-lead`;
- `git rev-parse HEAD` equals the SHA at launch;
- the Astro version is installed and the Playwright chromium binary exists.

It writes `<run>/doctor.json`. Run it first whenever anything looks off. Never drive an instance that doctor rejects, and never drive a server this harness did not start.

## Drive

```bash
node $V/bin/verify.mjs drive home-navigation      # or contact-lead-form | product-catalog | all
node $V/bin/verify.mjs static-check               # pnpm run check (astro check), logged with exit code
```

Each drive is a Playwright script in `$V/drives/<feature>.mjs`. It uses roles and accessible names from the source: `header` → `getByRole('link', { name: 'Liên hệ', exact: true })`, `form.getByLabel('Họ và tên', { exact: true })`, `getByRole('button', { name: 'Gửi yêu cầu báo giá' })`, `header nav` links, `header` → `button "Menu"` and `button "Nhận báo giá"`, `dialog#quote-dialog`, `form#contact-form`, `#mobile-menu`, and `#product-grid`. The exact recipe per feature, with selectors and expected end state, is in `$V/features/<feature>.md`:

- [home-navigation](features/home-navigation.md): home render, console and asset health, every internal link (resolved through redirects), header click-through and dropdown, hero CTAs, mobile menu, a depth-2 crawl, and `vercel.json` redirect targets.
- [contact-lead-form](features/contact-lead-form.md): `/lien-he` form (empty, bad email, whitespace-only, and valid fake lead), form action target, footer newsletter, and the no-real-egress invariant.
- [product-catalog](features/product-catalog.md): `/san-pham` → category → product → contact CTA, and home featured products.

The egress policy (`$V/lib/browser.mjs`) applies to every browser context:

- `127.0.0.1:4377/4378` continue.
- Formspree, Pancake, and other lead/CRM hosts (`LEAD_HOST_PATTERNS` in `$V/lib/config.mjs`) are fetched from the mock instead, and the mock's response is returned to the page.
- `GET` to `fonts.googleapis.com`, `fonts.gstatic.com`, and `cdn.sanity.io` continue.
- Everything else is aborted and logged.

The dev server itself fetches the public Sanity API server-side. That is a read of public content and is not intercepted.

## Evidence

Everything lands in `<VERIFY_EVIDENCE_DIR or $V/runs>/<run-id>/`. It is never deleted by cleanup.

| Path | What it proves |
| --- | --- |
| `prove.json` | Every step's command, exit code, duration, and log path, per-feature verdicts, and the evidence file count after cleanup |
| `logs/step-N-<step>.log` | Full stdout/stderr of each step, plus `[exit code N after Xms]` |
| `logs/astro-dev.log`, `logs/mock-server.log` | Server logs, including each SSR request and its status |
| `launch.json`, `doctor.json`, `cleanup.json` | Lifecycle facts: PIDs, ready time, signals sent, ports free afterward, files retained |
| `<feature>/result.json` | One entry per check: `id`, `pass`, `severity`, `expected`, `actual`, `evidence` files, and `repro` for failures |
| `<feature>/*.png`, `*.aria.yml` | Full-page screenshot and ARIA snapshot at each action and resulting state |
| `<feature>/console-*.json`, `network.json` | Console errors and warnings, page errors, HTTP ≥ 400, failed requests, and the egress decision for every external request |
| `mock/requests.jsonl`, `contact-lead-form/mock-requests.json` | Every request a lead backend would have received: method, fields, original target URL |
| `static-check.json` | `pnpm run check` exit code. A non-zero check makes `prove` exit 1 even when every drive passed. |

Proof standards:

- Drive the real user path: click links and buttons and submit forms through the page. Never call internal setters or post to the mock directly.
- Capture the action and the resulting state (before and after screenshots, the document status chain), not only the final screen.
- Verify side effects. A lead counts as delivered only when the mock recorded it with identical fields, and a link counts as working only when its redirect chain ends at 200 on a non-`/404` URL.
- Mocks sit only at the existing production boundary, the third-party form endpoint the browser posts to. Leads are fake, tagged with the run ID, and use `@example.invalid`.
- `FORMSPREE_ENDPOINT` is named like a safe switch, but it does nothing. The source never reads it, which `grep -rn FORMSPREE_ENDPOINT src` confirms by returning no hits. The real protection is the browser route, and `no-real-lead-egress` checks that it held.
- A failing check with a screenshot and repro is a successful verification. Never weaken a check to make it pass. Record unmet preconditions in the feature's Gotchas.

## Cleanup

```bash
node $V/bin/verify.mjs cleanup
```

- Reads the state file. Sends SIGTERM to the recorded astro PID, its descendants (pnpm → astro → workers), and the recorded listener PIDs, then does the same for the mock. Escalates to SIGKILL after 8s.
- Verifies that 4377/4378 have no listener and removes the state file.
- Removes `<repo>/.astro/`, the dev-generated and gitignored types dir, only when launch created it.
- Writes `cleanup.json` with the count of evidence files retained.
- Never kills by process name. With no state file it only reports who holds the ports and stops nothing.
- `prove` runs cleanup in a `finally` only when `!refused` and the state file's `launchToken` is the token this `prove` passed to its own `launch`. A refused `prove` (exit 3) never signals another session's PIDs and never deletes its state. After any manual or interrupted run of *this* instance, run `cleanup` yourself.

## Helpers

| Helper | Invocation |
| --- | --- |
| `bin/verify.mjs` | `node $V/bin/verify.mjs <launch\|doctor\|drive <feature\|all>\|static-check\|cleanup\|prove [features...]>` |
| `lib/mock-lead-server.mjs` | Started by launch. Standalone: `node $V/lib/mock-lead-server.mjs --port 4378 --log /tmp/req.jsonl`, then `curl 127.0.0.1:4378/__requests` |
| Env | `VERIFY_PORT` (4377), `VERIFY_MOCK_PORT` (4378), `VERIFY_STATE_DIR` (default `$V/.state`), `VERIFY_EVIDENCE_DIR` (default `$V/runs`), `VERIFY_RUN_ID`, `VERIFY_SKIP_STATIC=1` (skips `pnpm run check` in prove) |

To add a feature, write `drives/<id>.mjs` exporting `run({ browser, dir, netlog, request, runId })`, which returns a `Checks` object. Add the ID to `FEATURES` in `bin/verify.mjs` and add `features/<id>.md` plus an index line in `features/README.md`.

## Stand-in limits

The proof runs against `astro dev` on a Mac, not the Vercel deployment. These stay unverified until a run against a preview deployment covers them:

- `vercel.json` redirects (only their destinations are checked) and response headers/CSP;
- the static build output (`pnpm build`) and server functions;
- a real Formspree response or thank-you page;
- Vercel Web Analytics.
