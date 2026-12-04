---
title: "Project Changelog"
description: "Detailed log of all significant project changes and updates."
---

# Project Changelog

> **Current state on `main`:** the product catalog is read from Pancake POS at build time. Sanity.io was removed in PR #5 (merged 2026-12-03 08:25 Asia/Saigon). The site deploys as a Cloudflare Worker (PR #12, merged 2026-12-03 08:40 Asia/Saigon). The entries below are historical and describe an earlier design.

## 2026-12-03
### Documentation
- Evergreen docs (`codebase-summary`, `system-architecture`, `deployment-guide`, `tech-stack`, `code-standards`) updated to match `main`: Pancake POS catalog at build time, no Sanity, Cloudflare Workers deploy.


## 2025-12-28
### Features
- **Phase 02: Sanity Schemas Completed**: All 5 Sanity schemas (product, category, post, testimonial, siteSettings) implemented. This includes the creation of schemas, 11 GROQ queries written for data fetching, and configuration of the Sanity Studio Desk structure. All associated tests passed, code reviews were completed, and user approval was received.
- **Phase 01: Project Setup Completed**: Initial project setup including Astro 5.x, Sanity v3, Tailwind CSS, and TypeScript. Core project structure and initial configurations are complete.
