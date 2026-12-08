---
name: verify-noithatminhphuc
description: "Drive the Nội Thất Minh Phúc storefront (Astro, catalog from Pancake POS via a committed snapshot, web UI) the way a shopper does and capture proof: launch astro dev on 127.0.0.1:4377 with a local mock for lead endpoints and POS, run Playwright journeys for home/navigation, the contact form and the quote dialog, and the product catalog, then build the static site and test its output, and collect screenshots, ARIA snapshots, HTTP/console logs, and the requests the mock received. Use when you must prove a page, link, or form in this repo works (or find out that it doesn't), before or after changing src/, or when asked to verify noithatminhphuc."
---

# verify-noithatminhphuc

Primary surface: the public website (Astro 5 `astro dev`; catalog pages built from the committed POS snapshot `src/data/catalog-snapshot.json`, `/lien-he` rendered on demand). There is no CLI or API surface beyond the site and `scripts/catalog.mjs`.

The harness is a Node CLI with its own package (Playwright 1.59.1 ↔ chromium-1217). It is not an app dependency. Set this from the repo root:

```bash
V=.cursor/skills/verify-noithatminhphuc
```

One command proves everything (launch → doctor → drive all features → cleanup → `pnpm run check` → static build + `pnpm test:dist`):

```bash
VERIFY_EVIDENCE_DIR=/abs/path/for/evidence node $V/bin/verify.mjs prove
# exit 0 = every feature, static-check and static-build pass
# exit 1 = harness ran fully and a drive or static step failed
# exit 2 = harness/launch error
# exit 3 = refused (port busy / another instance is recorded). Does not stop that instance.
```

The feature map in `$V/features/README.md` is the source of truth for what each drive covers. Read it before adding or changing a journey. Check ids removed with the old demo pages are listed, with the reason and the expected 404/301, in `$V/ledger-dynamic-removed.json`.

## Launch

```bash
node $V/bin/verify.mjs launch
```

- Installs missing dependencies first. A missing `node_modules/.bin/astro` triggers `pnpm install --frozen-lockfile` (the repo's documented install). A missing `$V/node_modules/playwright` triggers `npm ci` in `$V`.
- Starts the mock server, `node $V/lib/mock-lead-server.mjs --port 4378 --log <run>/mock/requests.jsonl`.
- Starts the site with `pnpm exec astro dev --host 127.0.0.1 --port 4377` (the repo's `dev` script). The environment is pinned, whatever the shell holds:
  - `FORMSPREE_ENDPOINT=http://127.0.0.1:4378/f/verify`;
  - `CATALOG_SOURCE=snapshot`, `PANCAKE_POS_BASE_URL=http://127.0.0.1:4378/pos`, `PANCAKE_POS_SHOP_API_KEY=KEY-CANARY-HARNESS` (a canary, never a real key);
  - `DEPLOY_ENV`, `VERCEL_ENV` and `PUBLIC_SITE_URL` removed; `ASTRO_TELEMETRY_DISABLED=1`, `BROWSER=none`.
- No `.env` is needed.
- `VERIFY_SERVE=build` (CI sets it) serves the production build instead: `pnpm exec astro build` with the same pinned environment (log `<run>/logs/serve-build.log`; a failed build is a launch error, exit 2), then `pnpm exec wrangler dev --local --ip 127.0.0.1 --port 4377 --env-file <run>/wrangler-runtime.env` (the production Worker, log `<run>/logs/wrangler-dev.log`, ready line `Ready on`). The env file holds only the pinned runtime variables above, and passing it stops wrangler from loading a `.dev.vars` or `.env`. Every page is a prebuilt file, so drives do not wait on per-page compiles (the home-navigation crawl took 171.7s, then 90s with 6 pages at a time, under `astro dev` in CI), and `_headers`, `_redirects` and the 404 page are served as deployed. cleanup also removes `.wrangler/` when launch created it. The default, `dev`, keeps instant reloads while editing.
- Ready means all of these hold:
  - the log `<run>/logs/astro-dev.log` contains `watching for file changes` (`build`: `<run>/logs/wrangler-dev.log` contains `Ready on`);
  - the listener on 4377 is a descendant of the PID we spawned;
  - the mock answers `/__health`;
  - `GET /` returns 200 with `<title>Bàn ghế cafe giá rẻ, đẹp cho quán | Nội Thất Minh Phúc</title>` (`SITE_TITLE` in `lib/config.mjs`), which proves the catalog snapshot loaded and passed the guard.

  The timeout is 120s; ready is typically about 7s.
- Records PIDs, ports, git SHA, a per-process `launchToken`, and the evidence dir in `$V/.state/instance-4377.json`. Later commands read this file. `prove` passes `VERIFY_LAUNCH_TOKEN` to the children it spawns; cleanup from `prove` is a no-op (exit 3, processes left alone) unless that token matches.
- Refuses (exit 3) when 4377/4378 already has a listener or a recorded instance is still alive. `prove` that hits this case also exits 3 and does **not** run cleanup, even if `VERIFY_RUN_ID` matches the live session. Cleanup runs only when this process's launch wrote a matching `launchToken` into the state file. Override with `VERIFY_PORT=<p> VERIFY_MOCK_PORT=<p>` to run a second, isolated instance. Two instances can run side by side on different ports because each keeps its own state file. Nothing is written to the app's data: the catalog is read from the committed snapshot.
- Default `runId` is `YYYYMMDD-HHMMSSmmm-<pid>-<rand>` so two proves in the same second cannot collide.
- There is no seed step. The catalog is `src/data/catalog-snapshot.json` (29 models at the 2026-12-01 POS read).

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
node $V/bin/verify.mjs drive home-navigation      # or contact-lead-form | product-catalog | policy-pages | all
node $V/bin/verify.mjs static-check               # pnpm run check (astro check), logged with exit code
node $V/bin/verify.mjs static-build               # pnpm build from the snapshot, then pnpm test:dist (pass only if tests > 0, pass == tests, 0 fail, 0 skipped)
```

Each drive is a Playwright script in `$V/drives/<feature>.mjs`. It uses roles and accessible names from the source: `header` → `getByRole('link', { name: 'Liên hệ', exact: true })`, `form.getByLabel('Họ và tên', { exact: true })`, `getByRole('button', { name: 'Gửi yêu cầu báo giá' })`, `header nav` links, `header` → `button "Menu"` and `button "Nhận báo giá"`, `dialog#quote-dialog`, `form#contact-form`, `#mobile-menu`, `#product-grid` and `[data-product-count]`. The exact recipe per feature, with selectors and expected end state, is in `$V/features/<feature>.md`:

- [home-navigation](features/home-navigation.md): home render, console and asset health, every internal link (resolved through redirects), header click-through and the quote dialog, hero CTAs, mobile menu, a depth-3 crawl that must reach every catalog page, and `public/_redirects` redirect targets.
- [contact-lead-form](features/contact-lead-form.md): `/lien-he` quote form (empty, missing phone, missing area, whitespace-only, and valid fake lead), form action target, the `Nhận báo giá` dialog opened from a product card, and the no-real-egress invariant.
- [policy-pages](features/policy-pages.md): the footer link to each policy page from `/`, then each page opened directly; its `h1` and `article li` must equal the title and claims in `src/data/shop-policy.json`, with no other text in the article.
- [product-catalog](features/product-catalog.md): `/san-pham` → category → product → contact CTA, home featured products, the product URL set of the category pages, supplier codes on every catalog page, and no POS request during the run.

The egress policy (`$V/lib/browser.mjs`) applies to every browser context:

- `127.0.0.1:4377/4378` continue.
- Formspree, the POS API (`*.pages.fm`), `*.pancake.vn` / `*.pancake.biz` (except the image host) and other lead/CRM hosts (`LEAD_HOST_PATTERNS` in `$V/lib/config.mjs`) are fetched from the mock instead, and the mock's response is returned to the page.
- `GET` to `fonts.googleapis.com` and `fonts.gstatic.com` continue; `content.pancake.vn` continues only for `GET` requests of resource type `image` (product photos).
- Everything else is aborted and logged.

## Evidence

Everything lands in `<VERIFY_EVIDENCE_DIR or $V/runs>/<run-id>/`. It is never deleted by cleanup.

| Path | What it proves |
| --- | --- |
| `prove.json` | Every step's command, exit code, duration, and log path, per-feature verdicts, `staticCheck` and `staticBuild`, and the evidence file count |
| `logs/step-N-<step>.log` | Full stdout/stderr of each step, plus `[exit code N after Xms]` |
| `logs/astro-dev.log`, `logs/mock-server.log` | Server logs, including each request and its status |
| `launch.json`, `doctor.json`, `cleanup.json` | Lifecycle facts: PIDs, ready time, signals sent, ports free afterward, files retained |
| `<feature>/result.json` | One entry per check: `id`, `pass`, `severity`, `expected`, `actual`, `evidence` files, and `repro` for failures |
| `<feature>/*.png`, `*.aria.yml` | Full-page screenshot and ARIA snapshot at each action and resulting state |
| `<feature>/console-*.json`, `network.json` | Console errors and warnings, page errors, HTTP ≥ 400, failed requests, and the egress decision (with resource type) for every external request |
| `mock/requests.jsonl`, `contact-lead-form/mock-requests.json`, `product-catalog/pos-egress.json` | Every request a lead backend or POS would have received: method, fields, original target URL |
| `static-check.json` | `pnpm run check` exit code. A non-zero check makes `prove` exit 1 even when every drive passed. |
| `static-build.json`, `logs/static-build.log`, `logs/static-test-dist.log` | `pnpm build` exit code, `pnpm test:dist` exit code and test counts; the step fails when `test:dist` exits 0 with 0 tests, a skipped or a failed test |

Proof standards:

- Drive the real user path: click links and buttons and submit forms through the page. Never call internal setters or post to the mock directly.
- Capture the action and the resulting state (before and after screenshots, the document status chain), not only the final screen.
- Verify side effects. A lead counts as delivered only when the mock recorded it with identical fields, and a link counts as working only when its redirect chain ends at 200 on a non-`/404` URL.
- Mocks sit only at existing production boundaries: the third-party form endpoint the browser posts to, and the POS API base URL. Leads are fake, tagged with the run ID, and use `@example.invalid`.
- A journey step whose element is missing is recorded as a failed `precondition` check under the same id, never skipped.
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
- `prove` runs cleanup in a `finally` only when `!refused` and the state file's `launchToken` is the token this `prove` passed to its own `launch`, then runs the static steps (`astro build` must not share the project with `astro dev`). A refused `prove` (exit 3) never signals another session's PIDs, never deletes its state, runs no static step and creates or writes nothing in its run's evidence dir (no log, no `prove.json`: with the same `VERIFY_RUN_ID` and `VERIFY_EVIDENCE_DIR` that dir is the live session's). After any manual or interrupted run of *this* instance, run `cleanup` yourself.

## Helpers

| Helper | Invocation |
| --- | --- |
| `bin/verify.mjs` | `node $V/bin/verify.mjs <launch\|doctor\|drive <feature\|all>\|static-check\|static-build\|cleanup\|prove [features...]>` |
| `lib/mock-lead-server.mjs` | Started by launch. Standalone: `node $V/lib/mock-lead-server.mjs --port 4378 --log /tmp/req.jsonl`, then `curl 127.0.0.1:4378/__requests` |
| Env | `VERIFY_PORT` (4377), `VERIFY_MOCK_PORT` (4378), `VERIFY_STATE_DIR` (default `$V/.state`), `VERIFY_EVIDENCE_DIR` (default `$V/runs`), `VERIFY_RUN_ID`, `VERIFY_SKIP_STATIC=1` (skips both static steps; prove then exits 1, never 0) |

To add a feature, write `drives/<id>.mjs` exporting `run({ browser, dir, netlog, request, runId })`, which returns a `Checks` object. Add the ID to `FEATURES` in `bin/verify.mjs` and add `features/<id>.md` plus an index line in `features/README.md`.

## Stand-in limits

The browser proof runs against `astro dev` on a Mac (in CI: the production build under `wrangler dev`, `VERIFY_SERVE=build`; its local runtime may lag the deployed one, wrangler warns when `compatibility_date` is newer than it supports), not the deployment. `static-build` adds the production build output (`dist/` without the Worker bundle `dist/_worker.js`, see `tests/helpers/build-output.mjs`: pages, sitemap, JSON-LD, the Worker's on-demand routes) and checks `public/_redirects` and `public/_headers` (Cloudflare syntax: redirects, CSP and other headers) as configuration. These stay unverified until a run against a deployment covers them:

- redirects and response headers/CSP as the host serves them (`public/_redirects`, `public/_headers`; `vercel.json` mirrors them while the site is on Vercel);
- a production build reading live POS (needs the key, Production only);
- a real Formspree response or thank-you page;
- GA4.
