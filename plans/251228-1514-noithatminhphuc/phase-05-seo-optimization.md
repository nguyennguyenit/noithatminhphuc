---
phase: 05
title: "SEO Optimization"
effort: 6h
status: completed
completed: 2025-12-29
---

# Phase 05: SEO Optimization

## Context

Implement comprehensive SEO for Vietnamese furniture e-commerce: meta tags, schema.org, sitemap, robots.txt, and performance optimization.

## Overview

- Meta tags and Open Graph
- Schema.org structured data
- Sitemap and robots.txt
- Breadcrumbs with schema
- Performance optimization

## Requirements

- All pages from Phase 03-04 complete
- Sanity content populated

## Implementation Steps

### 1. SEO Component (1h)

`src/components/SEO.astro`:
```astro
---
interface Props {
  title: string;
  description: string;
  image?: string;
  type?: 'website' | 'article' | 'product';
  noindex?: boolean;
}
const { title, description, image, type = 'website' } = Astro.props;
const canonicalURL = new URL(Astro.url.pathname, Astro.site);
---

<!-- Primary -->
<title>{title} | Noi That Minh Phuc</title>
<meta name="description" content={description} />
<link rel="canonical" href={canonicalURL} />

<!-- Open Graph -->
<meta property="og:type" content={type} />
<meta property="og:url" content={canonicalURL} />
<meta property="og:title" content={title} />
<meta property="og:description" content={description} />
<meta property="og:image" content={image} />
<meta property="og:locale" content="vi_VN" />

<!-- Twitter -->
<meta name="twitter:card" content="summary_large_image" />
```

### 2. Schema.org - LocalBusiness (1h)

Add to homepage:
```json
{
  "@context": "https://schema.org",
  "@type": "FurnitureStore",
  "name": "Noi That Minh Phuc",
  "image": "https://...",
  "url": "https://noithatminhphuc.vn",
  "telephone": "0799169486",
  "email": "noithatminhphuc.nc@gmail.com",
  "address": [{
    "@type": "PostalAddress",
    "streetAddress": "69 duong 39 Van Phuc City",
    "addressLocality": "Thu Duc",
    "addressRegion": "Ho Chi Minh",
    "addressCountry": "VN"
  }],
  "openingHours": "Mo-Sa 08:00-18:00"
}
```

### 3. Schema.org - Product (1h)

Add to product detail pages:
```json
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "{product.name}",
  "image": "{product.images[0]}",
  "description": "{product.description}",
  "brand": {
    "@type": "Brand",
    "name": "Noi That Minh Phuc"
  },
  "offers": {
    "@type": "Offer",
    "price": "{product.price}",
    "priceCurrency": "VND",
    "availability": "https://schema.org/InStock"
  }
}
```

### 4. Schema.org - BreadcrumbList (30min)

`src/components/Breadcrumb.astro`:
```astro
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Trang Chu", "item": "/" },
    { "@type": "ListItem", "position": 2, "name": "{category}", "item": "/san-pham/{category}" },
    { "@type": "ListItem", "position": 3, "name": "{product}" }
  ]
}
</script>

<nav aria-label="Breadcrumb">
  <ol class="flex items-center gap-2 text-sm text-gray-600">
    {items.map((item, i) => (
      <li>
        {i > 0 && <span>/</span>}
        <a href={item.href}>{item.label}</a>
      </li>
    ))}
  </ol>
</nav>
```

### 5. Sitemap Configuration (30min)

`astro.config.mjs`:
```js
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://noithatminhphuc.vn',
  integrations: [
    sitemap({
      changefreq: 'weekly',
      priority: 0.7,
      i18n: { defaultLocale: 'vi' },
    }),
  ],
});
```

### 6. robots.txt (15min)

`public/robots.txt`:
```
User-agent: *
Allow: /
Disallow: /studio/
Sitemap: https://noithatminhphuc.vn/sitemap-index.xml
```

### 7. Performance Optimization (1.5h)

#### Image Optimization
- Use Sanity image CDN with transforms
- Lazy load below-fold images
- WebP format with fallback

```ts
// src/lib/sanity.ts
import imageUrlBuilder from '@sanity/image-url';

export function urlFor(source) {
  return builder.image(source).auto('format').quality(80);
}
```

#### Core Web Vitals
- Preload critical fonts
- Inline critical CSS
- Defer non-essential JS

```astro
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preload" as="style" href="/fonts/be-vietnam-pro.css" />
```

### 8. Analytics Setup (30min)

- Google Analytics 4 (GA4)
- Google Search Console verification
- Meta tag or DNS verification

## Todo List

- [x] Create SEO component with meta tags
- [x] Add Open Graph tags to all pages
- [x] Create LocalBusiness schema for homepage
- [x] Create Product schema for detail pages
- [x] Create BreadcrumbList schema
- [x] Configure @astrojs/sitemap
- [x] Create robots.txt
- [x] Optimize Sanity images with CDN
- [x] Add lazy loading to images
- [x] Preload fonts
- [x] Add GA4 tracking script
- [ ] Verify Google Search Console (requires deployment)

## Success Criteria

- [ ] All pages have unique title + description
- [ ] Open Graph previews work on Facebook
- [ ] Schema markup validates (Google Rich Results Test)
- [ ] Sitemap accessible at /sitemap-index.xml
- [ ] robots.txt blocks /studio
- [ ] Lighthouse SEO score > 95
- [ ] Lighthouse Performance score > 90
- [ ] Images load as WebP
