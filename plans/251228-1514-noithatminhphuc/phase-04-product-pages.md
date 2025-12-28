---
phase: 04
title: "Product Pages"
effort: 8h
status: completed
---

# Phase 04: Product Pages

## Context

Build Product Category page with filters and Product Detail page with gallery, specs, and reviews.

## Overview

- Category listing with filter sidebar
- Product detail with image gallery
- Product cards with badges
- Related products section

## Requirements

- Phase 02 Sanity schemas completed
- Products seeded in Sanity

## Implementation Steps

### 1. Product Card Component (1h)

`src/components/ProductCard.astro`:
```astro
<article class="group relative bg-white rounded-lg shadow-sm hover:shadow-md">
  <!-- Badges: Moi, Giam Gia -->
  <div class="absolute top-2 left-2 flex gap-2">
    {isNew && <span class="badge-new">Moi</span>}
    {discount && <span class="badge-sale">-{discount}%</span>}
  </div>

  <!-- Image -->
  <div class="aspect-square overflow-hidden">
    <img class="group-hover:scale-105 transition" />
  </div>

  <!-- Info -->
  <div class="p-4">
    <p class="text-sm text-wood-600">{category}</p>
    <h3 class="font-medium">{name}</h3>
    <div class="flex items-center gap-2">
      <span class="text-wood-600 font-bold">{formatPrice(price)}</span>
      {originalPrice && <span class="line-through text-gray-400">{formatPrice(originalPrice)}</span>}
    </div>
  </div>
</article>
```

### 2. Category Page (3h)

`src/pages/san-pham/[category].astro`:

#### Layout
- Breadcrumb
- Category title + description
- Filter sidebar (left)
- Product grid (right)

#### Filters
- Price range (slider or checkboxes)
- Material: Go, Kim Loai, Vai, Da
- Color swatches
- Sort: Moi nhat, Gia thap - cao, Gia cao - thap

```astro
<div class="container grid md:grid-cols-4 gap-8">
  <!-- Sidebar -->
  <aside class="md:col-span-1">
    <FilterSection title="Gia">
      <input type="range" />
    </FilterSection>
    <FilterSection title="Chat Lieu">
      <!-- Checkboxes -->
    </FilterSection>
  </aside>

  <!-- Products -->
  <div class="md:col-span-3">
    <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
      {products.map(p => <ProductCard product={p} />)}
    </div>
  </div>
</div>
```

### 3. Product Detail Page (3h)

`src/pages/san-pham/[category]/[slug].astro`:

#### Left Column (Images)
- Main image (large)
- Thumbnail strip below
- Lightbox on click

#### Right Column (Info)
- Breadcrumb
- Product name
- Price (with original if discounted)
- Badges: Moi, Ban Chay, Con Hang
- Short description
- Specifications table:
  - Chat Lieu (Material)
  - Kich Thuoc (Dimensions)
  - Mau Sac (Colors available)
- CTA: "Lien He Dat Hang" button
- Hotline prominent

#### Below Fold
- Full description tabs
- Customer reviews
- Related products (4)

```astro
<div class="container grid md:grid-cols-2 gap-8">
  <!-- Gallery -->
  <div>
    <img id="main-image" class="aspect-square object-cover" />
    <div class="flex gap-2 mt-4">
      {images.map(img => <Thumbnail />)}
    </div>
  </div>

  <!-- Info -->
  <div>
    <Breadcrumb items={[...]} />
    <h1 class="text-2xl font-bold">{product.name}</h1>
    <div class="flex items-center gap-4 mt-4">
      <span class="text-3xl text-wood-600">{formatPrice(price)}</span>
      <span class="badge-stock">Con Hang</span>
    </div>
    <!-- ... -->
  </div>
</div>
```

### 4. Related Products (1h)

`src/components/RelatedProducts.astro`:
- Query 4 products from same category
- Exclude current product
- Display as horizontal scroll on mobile

## Todo List

- [ ] Create ProductCard component with badges
- [ ] Create price formatter utility (VND)
- [ ] Build category page with grid
- [ ] Implement filter sidebar UI
- [ ] Add client-side filtering (JS)
- [ ] Build product detail page layout
- [ ] Create image gallery with thumbnails
- [ ] Add lightbox for images
- [ ] Create specifications table
- [ ] Add reviews section
- [ ] Build related products component
- [ ] Create breadcrumb component

## Success Criteria

- [ ] Category page lists products from Sanity
- [ ] Filters work (client-side JS)
- [ ] Product detail shows all info
- [ ] Image gallery switches on thumbnail click
- [ ] Price displays in VND format (1.500.000d)
- [ ] Badges render correctly
- [ ] Mobile responsive
