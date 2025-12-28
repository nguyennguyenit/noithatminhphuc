---
title: "Noi That Minh Phuc E-commerce Website"
description: "Vietnamese furniture e-commerce with Astro 5, Sanity v3, Scandinavian design"
status: in_progress
priority: P1
effort: 32h
branch: master
tags: [astro, sanity, ecommerce, vietnamese, furniture]
created: 2025-12-28
---

# Noi That Minh Phuc - Implementation Plan

## Overview

Build a furniture e-commerce website for Vietnamese market using Astro 5.x + Sanity v3 + Tailwind CSS. Scandinavian warm design with wood tones and natural colors.

## Tech Stack

| Technology | Purpose |
|------------|---------|
| Astro 5.x | Static site generation |
| Sanity v3 | Headless CMS (products, blog) |
| Tailwind 4.x | Styling |
| Formspree | Contact forms |
| Vercel | Hosting + CDN |

## Phase Overview

| Phase | Title | Effort | Status |
|-------|-------|--------|--------|
| 01 | [Project Setup](./phase-01-setup.md) | 4h | completed |
| 02 | [Sanity Schemas](./phase-02-sanity-schemas.md) | 4h | completed |
| 03 | [Core Pages](./phase-03-core-pages.md) | 10h | completed |
    35→| 04 | [Product Pages](./phase-04-product-pages.md) | 8h | in_progress |
| 04 | [Product Pages](./phase-04-product-pages.md) | 8h | pending |
| 05 | [SEO Optimization](./phase-05-seo-optimization.md) | 6h | pending |

## Key Pages

1. **Homepage** - Hero slider, categories, featured products, testimonials
2. **Product Category** - Grid with filters (price, material, color)
3. **Product Detail** - Gallery, specs, reviews, badges
4. **Contact** - 3 locations, hotline, email, Formspree form
5. **Blog** - Sanity-powered articles

## Contact Info

- Office: 69 duong 39 Van Phuc City, Hiep Binh Phuoc, Thu Duc, HCM
- South warehouse: Vinh Loc B, Binh Chanh, HCM
- North warehouse: Lien Ha, Dong Anh, Ha Noi
- Hotline: 0799 169 486
- Email: noithatminhphuc.nc@gmail.com

## Design System

- **Style**: Scandinavian warm
- **Font**: Be Vietnam Pro
- **Colors**: Warm neutrals, wood tones (#8B7355), sage green (#9CAF88)
- **Spacing**: 8px base unit

## Success Criteria

- [ ] All pages render correctly in Vietnamese
- [ ] Lighthouse score > 90
- [ ] Sanity Studio accessible at /studio
- [ ] Contact form submits to Formspree
- [ ] SEO: sitemap, robots.txt, schema markup
- [ ] Mobile responsive
