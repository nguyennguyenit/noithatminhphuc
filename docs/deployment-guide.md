# Deployment Guide

This guide covers deployment configuration and environment setup for the Noithatminhphuc website.

## Environment Variables

### Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `PUBLIC_SANITY_PROJECT_ID` | Sanity project ID | `abc123xyz` |
| `PUBLIC_SANITY_DATASET` | Sanity dataset name | `production` |
| `FORMSPREE_ENDPOINT` | Full URL of the Formspree form used by the contact form (`/lien-he`) and the footer newsletter | `https://formspree.io/f/<form-id>` |

### Lead form endpoint (`FORMSPREE_ENDPOINT`)

- Must be an absolute `https://` URL (a bare form id or a URL without scheme is rejected).
- Set it in Vercel for Production (and Preview if used), then redeploy: Vercel applies env changes only to new deployments, and Astro reads the variable only when it was present at build time.
- If it is missing or invalid, the contact form is disabled with a hotline notice and the footer newsletter is hidden on every page; the server logs `[lead-endpoint] FORMSPREE_ENDPOINT is missing…`. No lead is posted anywhere.
- The newsletter posts to the same form with `subject=Đăng ký nhận tin (footer)`; both forms carry the `_gotcha` honeypot.

### Optional Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `PUBLIC_GA4_ID` | Google Analytics 4 Measurement ID | `G-XXXXXXXXXX` |

### Rebuild and freshness (runtime, Production only)

| Variable | Used by |
|----------|---------|
| `POS_WEBHOOK_SECRET` | `POST /api/pos-webhook` (header `x-pos-webhook-secret`, ≥ 32 letters/digits) |
| `CRON_SECRET` | `GET /api/rebuild-cron`, `GET /api/freshness-cron` (Vercel cron Bearer, ≥ 32 letters/digits) |
| `DEPLOY_HOOK_URL` | webhook and nightly cron → Deploy Hook for `main`; only `https://api.vercel.com/v1/integrations/deploy/…` or `https://api.cloudflare.com/client/v4/{workers/builds,pages/webhooks}/deploy_hooks/<id>` (default port, no user/password, no fragment); `VERCEL_DEPLOY_HOOK_URL` still read as fallback |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | freshness alert |

Crons, setup order and the runbook (alerts, price change over 30%, rollback): README, section "Rebuild and freshness".

## Google Analytics 4 Setup

### 1. Create GA4 Property
1. Go to [Google Analytics](https://analytics.google.com/)
2. Create a new GA4 property for your website
3. Get your Measurement ID (format: `G-XXXXXXXXXX`)

### 2. Configure Environment Variable
Add the GA4 Measurement ID to your deployment platform:

**Vercel:**
```bash
vercel env add PUBLIC_GA4_ID
# Enter: G-XXXXXXXXXX
```

**Local Development (.env):**
```env
PUBLIC_GA4_ID=G-XXXXXXXXXX
```

### 3. Verify Installation
- Deploy your changes
- Open your website and check browser DevTools Network tab
- Look for requests to `googletagmanager.com`
- Verify events appear in GA4 Realtime reports

### Notes
- Analytics only loads when `PUBLIC_GA4_ID` is set
- If the variable is empty or missing, no tracking scripts are injected
- This prevents errors in development environments without GA4 configured

## Vercel Deployment

The project uses `@astrojs/vercel` adapter with Web Analytics enabled.

### Configuration (astro.config.mjs)
```javascript
adapter: vercel({
  webAnalytics: { enabled: true },
}),
```

### Deploy Steps
1. Connect your GitHub repository to Vercel
2. Set environment variables in Vercel dashboard
3. Deploy via git push or Vercel CLI

## Build Commands

```bash
# Development
npm run dev

# Production build
npm run build

# Preview production build
npm run preview
```

## SEO Verification

After deployment, verify:
- [ ] Sitemap accessible at `/sitemap-index.xml`
- [ ] robots.txt accessible at `/robots.txt`
- [ ] Schema.org markup validated via [Google Rich Results Test](https://search.google.com/test/rich-results)
- [ ] GA4 tracking events in Realtime reports
