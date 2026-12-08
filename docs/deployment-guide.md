# Deployment Guide

This guide covers deployment configuration and environment setup for the Noithatminhphuc website.

The site deploys as the Cloudflare Worker `noithatminhphuc` (PR #12). The product catalog is read from Pancake POS at build time (Sanity.io was removed in PR #5). Variable **names** only are listed here; never commit or print values. The full name list and comments are in `.env.example`. Cloudflare dashboard placement: `docs/cloudflare-setup.md`.

## Environment Variables

### Catalog and production switch (build time)

| Variable | Description |
|----------|-------------|
| `DEPLOY_ENV` | Set to `production` only for the production build. `VERCEL_ENV=production` is still accepted (`src/lib/deploy-env.ts`). |
| `PANCAKE_POS_SHOP_API_KEY` | Required for a production (live POS) build. |
| `PANCAKE_POS_SHOP_ID` | Shop id for the POS client. |
| `CATALOG_SOURCE` | Optional. `live` reads POS even outside production (requires `PANCAKE_POS_SHOP_API_KEY`; supported in tests and local mocks; do not put a production key on preview). `snapshot` forces the committed snapshot `src/data/catalog-snapshot.json` (escape hatch in production, warned; no key; the soft variation-drop and price-jump checks do not run). |

Without `CATALOG_SOURCE`, the default is the committed snapshot in dev, CI, and preview (no POS key), and live POS in production (`PANCAKE_POS_SHOP_API_KEY` required; a POS error or missing key fails the build, with no snapshot fallback). See README, section "Catalog source".

### Lead form endpoint (`FORMSPREE_ENDPOINT`)

| Variable | Description | Example |
|----------|-------------|---------|
| `FORMSPREE_ENDPOINT` | Full URL of the Formspree form used by the contact form (`/lien-he`) and the footer newsletter | `https://formspree.io/f/<form-id>` |

- Must be an absolute `https://` URL (a bare form id or a URL without scheme is rejected).
- Set it on Cloudflare both as a build variable (footer newsletter on prerendered pages) and as a runtime variable (`/lien-he`, read at request time); a build variable change needs a new build. See `cloudflare-setup.md` §2.
- `/lien-he` reads a non-empty runtime `FORMSPREE_ENDPOINT` first, then the build value (`src/lib/lead-endpoint.ts`). The footer newsletter on prerendered pages uses the build value only; a later runtime change does not update those pages. A valid runtime value can keep the contact form working when the build variable was missing; a non-empty invalid runtime value locks `/lien-he` even if the build value was valid. The newsletter on static pages is hidden when the build value is missing or invalid. Only when both sources are unusable is the contact form disabled (with a hotline notice) and the newsletter hidden site-wide. The server logs `[lead-endpoint] FORMSPREE_ENDPOINT is missing…` when the value used for that render is rejected. No lead is posted from a disabled form.
- The newsletter posts to the same form with `subject=Đăng ký nhận tin (footer)`; both forms carry the `_gotcha` honeypot.

### Optional Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `PUBLIC_GA4_ID` | Google Analytics 4 Measurement ID | `G-XXXXXXXXXX` |

### Rebuild and freshness (runtime, Production only)

| Variable | Used by |
|----------|---------|
| `POS_WEBHOOK_SECRET` | `POST /api/pos-webhook` (header `x-pos-webhook-secret`, ≥ 32 letters/digits) |
| `CRON_SECRET` | `GET /api/rebuild-cron`, `GET /api/freshness-cron` for manual calls (Bearer, ≥ 32 letters/digits); the Cron Triggers do not use it |
| `DEPLOY_HOOK_URL` | webhook and nightly cron → Deploy Hook for `main`; only `https://api.vercel.com/v1/integrations/deploy/<project>/<id>` or `https://api.cloudflare.com/client/v4/{workers/builds,pages/webhooks}/deploy_hooks/<id>` (default port, no user/password, no fragment, id segments non-empty and, decoded, free of `/`, `\`, `.`, `..`); `VERCEL_DEPLOY_HOOK_URL` still read as fallback |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | freshness alert |

Crons, setup order and the runbook (alerts, price change over 30%, rollback): README, section "Rebuild and freshness".

## Google Analytics 4 Setup

### 1. Create GA4 Property
1. Go to [Google Analytics](https://analytics.google.com/)
2. Create a new GA4 property for your website
3. Get your Measurement ID (format: `G-XXXXXXXXXX`)

### 2. Configure Environment Variable
Add the GA4 Measurement ID to your deployment platform:

**Cloudflare:** Worker > Settings > Build > Build variables and secrets, add `PUBLIC_GA4_ID` (read at build time), then rebuild.

**Local Development (.env):**
```env
PUBLIC_GA4_ID=G-XXXXXXXXXX
```

### 3. Events

The tag (`src/lib/analytics/ga4-tag.ts`) sends the default page views, with `page_location` and `page_referrer` set from an allowlist, not a filter: `page_location` is the origin plus the path only when it is a route of the site (`src/lib/analytics/site-paths.ts`: fixed pages, categories, policy pages, every product and published post of the build; any other path is sent as `/(khac)`), plus `utm_source`, `utm_medium` and `utm_campaign` only when the value matches `^[a-z0-9_-]{1,40}$` and holds fewer than 7 digits (a campaign code, never a phone number; every other query parameter, `utm_term`, `utm_content` and the fragment are dropped); `page_referrer` is only the host of another site (`https://host/`; a host with 7 digits or more is sent as `(khac)`), or, for this site, a fixed route without a query, or the route pattern of `src/pages` when the referrer is an existing product or blog page (`/san-pham/[category]/[slug]/`, `/blog/[slug]/`); a path that is not a page is sent as `/(khac)`. So a link that carries a phone number or an email in its path or query never reaches GA4. The on-demand `/lien-he/` page knows the same dynamic routes (the pinned product list `MODEL_MAP` and the frontmatter of the published posts, `src/lib/analytics/site-paths-worker.ts`), so it reports them as the pattern too. The site adds five events (`src/lib/analytics/conversion-events.ts`); each carries only the parameter below, with one of the fixed values listed there, never what a visitor typed (name, phone, email, message, quantity, product):

| Event | When | Parameter |
| :-- | :-- | :-- |
| `click_call` | a `tel:` link is clicked | `link_location`: `header`, `footer`, `quote_dialog`, `main` |
| `click_zalo` | a `https://zalo.me/…` link is clicked (the site links no other chat channel) | `link_location` |
| `quote_form_open` | the "Nhận báo giá" dialog opens, or the `/lien-he/` form gets its first focus | `form_id`: `quote-form`, `contact-form` |
| `quote_submit` | a quote form passes the browser checks and is being sent (the click) | `form_id` |
| `generate_lead` | Formspree answered that it stored the request (2xx with `{"ok": true}`) | `form_id` |

When `FORMSPREE_ENDPOINT` is on `https://formspree.io`, the quote forms post with `fetch` (`Accept: application/json`, `src/lib/analytics/conversion-tracking-client.ts`) so the site sees Formspree's answer: `generate_lead` fires once per stored request, not on a repeated click while one is in flight, not on reload. While a request is in flight the form is read-only, and after success it resets only if it still holds what was sent. Any other answer (error status, network or CSP error) posts the form the classic way, as before, so no lead is lost (the post carries exactly what was submitted at the click, even if the form changed meanwhile); Formspree then shows its own page and no `generate_lead` is sent. The CSP `connect-src` allows `https://formspree.io` for this (`public/_headers`); an endpoint on another host keeps the classic post and has no `generate_lead`. In GA4 (Admin > Events), mark `generate_lead` as a key event; `click_call` and `click_zalo` too if wanted.

### 4. Verify with DebugView
1. Set `PUBLIC_GA4_ID` (step 2) and rebuild. Open the site through [Tag Assistant](https://tagassistant.google.com/) (or with Google's "Google Analytics Debugger" Chrome extension on): DebugView lists only devices in debug mode.
2. GA4 > Admin > DebugView: pick the device, then click the hotline, a "Nhắn Zalo" button, open "Nhận báo giá" and send a test request.
3. Check each event's parameters: only `link_location` or `form_id` besides GA4's own (`page_location`, `page_title`, …). A failed send must show `quote_submit` without `generate_lead`.
4. Delete the test lead in Formspree.

### Notes
- Analytics only loads when `PUBLIC_GA4_ID` is set: with it unset or blank no script is injected and no request goes to Google (`tests/ga4-conversion-events.test.mjs`).
- A value that is not a Measurement ID (`G-` then letters and digits) fails the build.
- Page URLs carry no form data (both quote forms use `POST`), and `page_location` / `page_referrer` are allowlisted besides (see above).

## Cloudflare Workers Deployment

The project uses the `@astrojs/cloudflare` 12 adapter (`astro.config.mjs`, entry `src/worker.ts`) and deploys as the Worker in `wrangler.jsonc` through Workers Builds (`pnpm build`, then `npx wrangler deploy`). Static redirects and headers: `public/_redirects`, `public/_headers`. Variables, Deploy Hook, domains, checks and rollback: [cloudflare-setup.md](cloudflare-setup.md). `vercel.json` stays as the way back to Vercel.

## Build Commands

```bash
# Development (snapshot catalog)
pnpm dev

# Production build
pnpm build

# Preview production build
pnpm preview
```

Other commands (`pnpm test`, `pnpm test:build`, `pnpm test:dist`, `pnpm catalog:check`): README, section "Commands".

## SEO Verification

After deployment, verify:
- [ ] Sitemap accessible at `/sitemap-index.xml`
- [ ] robots.txt accessible at `/robots.txt`
- [ ] Schema.org markup validated via [Google Rich Results Test](https://search.google.com/test/rich-results)
- [ ] GA4 tracking events in Realtime reports
