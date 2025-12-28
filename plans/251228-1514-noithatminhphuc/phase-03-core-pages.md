---
phase: 03
title: "Core Pages"
effort: 10h
status: completed
---

# Phase 03: Core Pages

## Context

Build Homepage, Contact page, and Blog with all sections and Vietnamese content.

## Overview

- Implement Homepage with all 10 sections
- Build Contact page with 3 locations
- Create Blog listing and detail pages
- Responsive design for all pages

## Requirements

- Phase 01 + 02 completed
- Sanity populated with sample data

## Implementation Steps

### 1. Header Component (1h)

`src/components/layout/Header.astro`:
- TopBar: announcement + hotline + email
- Logo (left)
- Navigation: Trang Chu, San Pham, Gioi Thieu, Blog, Lien He
- Mobile hamburger menu

```astro
<header class="sticky top-0 z-50 bg-white shadow-sm">
  <TopBar />
  <nav class="container mx-auto flex items-center justify-between py-4">
    <!-- Logo + Nav + Mobile Menu -->
  </nav>
</header>
```

### 2. Footer Component (1h)

`src/components/layout/Footer.astro`:
- 4 columns: About, Quick Links, Contact, Social
- Copyright
- Background: wood-800

### 3. Homepage Sections (5h)

#### 3.1 Hero Banner Slider
- Swiper.js or CSS-only carousel
- 3 slides from Sanity siteSettings

#### 3.2 About Intro
- Image left, text right
- Brief company intro

#### 3.3 Category Grid
- 4-6 cards from Sanity
- Image + name + count

#### 3.4 Featured Products
- 8 products (2 rows x 4)
- ProductCard component

#### 3.5 Why Choose Us
- 4 icons with text
- Free shipping, quality, support, warranty

#### 3.6 Testimonials
- Carousel of reviews
- Star rating

#### 3.7 Blog Preview
- 3 latest posts

#### 3.8 CTA Section
- Full-width banner
- "Lien He Ngay" button

### 4. Contact Page (2h)

`src/pages/lien-he.astro`:
- 3 location cards with maps
- Contact form (Formspree)
- Hotline prominent

```astro
<section class="grid md:grid-cols-3 gap-6">
  <LocationCard
    title="Van Phong"
    address="69 duong 39 Van Phuc City, Hiep Binh Phuoc, Thu Duc"
  />
  <LocationCard
    title="Kho Mien Nam"
    address="Vinh Loc B, Binh Chanh, TP HCM"
  />
  <LocationCard
    title="Kho Mien Bac"
    address="Lien Ha, Dong Anh, Ha Noi"
  />
</section>
```

Form fields:
- Ho Ten (name)
- So Dien Thoai (phone)
- Email
- Noi Dung (message)

### 5. Blog Pages (1h)

`src/pages/blog/index.astro`:
- Grid of blog cards
- Title, excerpt, date, image

`src/pages/blog/[slug].astro`:
- Full article with portable text
- Share buttons
- Related posts

## Todo List

- [ ] Create Header with TopBar and mobile menu
- [ ] Create Footer with 4 columns
- [ ] Build Hero slider section
- [ ] Build About intro section
- [ ] Build Category grid section
- [ ] Build Featured products section
- [ ] Build Why choose us section
- [ ] Build Testimonials carousel
- [ ] Build Blog preview section
- [ ] Build CTA section
- [ ] Create Contact page with 3 locations
- [ ] Integrate Formspree contact form
- [ ] Create Blog listing page
- [ ] Create Blog detail page with portable text

## Success Criteria

- [ ] Homepage loads with all 10 sections
- [ ] Mobile navigation works
- [ ] Contact form submits successfully
- [ ] Blog posts render from Sanity
- [ ] All text in Vietnamese
- [ ] Responsive on mobile/tablet/desktop
