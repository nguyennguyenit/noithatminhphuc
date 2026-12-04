---
title: "Project Roadmap"
description: "High-level overview of project phases and milestones."
status: in_progress
---

# Project Roadmap: Noi That Minh Phuc E-commerce Website

> **Current state on `main`:** the product catalog is read from Pancake POS at build time. Sanity.io was removed in PR #5 (merged 2026-12-03 08:25 Asia/Saigon). The site deploys as a Cloudflare Worker (PR #12, merged 2026-12-03 08:40 Asia/Saigon). The entries below are historical and describe an earlier design.


## Overview

This document outlines the key phases, milestones, and progress for the Noi That Minh Phuc e-commerce website development.

## Phases

| Phase | Title | Status | Completion % | Start Date | End Date |
|-------|-------|--------|--------------|------------|----------|
| 01    | Project Setup | completed | 100% | 2025-12-28 | 2025-12-28 |
| 02    | Sanity Schemas | completed | 100% | 2025-12-28 | 2025-12-28 |
| 03    | Core Pages | completed | 100% | 2025-12-28 | 2025-12-28 |
| 04    | Product Pages | completed | 100% | 2025-12-28 | 2025-12-28 |
| 05    | SEO Optimization | in_progress | 0% | 2025-12-28 |

## Changelog

### 2025-12-28
- **Phase 04: Product Pages Completed**: Implemented ProductCard, Breadcrumb, ProductFilterSidebar, ProductImageGallery, ProductSpecsTable, RelatedProducts components. Created Category page with client-side filters, Product Detail page with gallery, specs, reviews, and All Products listing page. Added RELATED_PRODUCTS query and getDiscountPercentage utility.
- **Phase 03: Core Pages Completed**: Homepage with 10 sections, Contact page with 3 locations and Formspree form, Blog listing and detail pages with PortableText. All pages server-rendered for Sanity content.
- **Phase 02: Sanity Schemas Completed**: All 5 Sanity schemas (product, category, post, testimonial, siteSettings) implemented, 11 GROQ queries written, and Desk structure configured. All tests passed and code reviewed.
- **Phase 01: Project Setup Completed**: Initial project setup with Astro 5, Sanity, Tailwind, and TypeScript.
