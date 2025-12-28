---
phase: 02
title: "Sanity Schemas"
effort: 4h
status: completed
---

# Phase 02: Sanity Schemas

## Context

Define content models for products, categories, blog posts, testimonials, and site settings in Sanity v3.

## Overview

- Create Sanity schemas for all content types
- Configure image optimization
- Set up GROQ queries
- Seed sample data

## Requirements

- Sanity project created (from Phase 01)
- Understanding of furniture catalog structure

## Implementation Steps

### 1. Schema: Product (1h)

`sanity/schemas/product.ts`:
```ts
export const product = {
  name: 'product',
  title: 'San Pham',
  type: 'document',
  fields: [
    { name: 'name', title: 'Ten', type: 'string' },
    { name: 'slug', title: 'Slug', type: 'slug', options: { source: 'name' } },
    { name: 'category', title: 'Danh Muc', type: 'reference', to: [{ type: 'category' }] },
    { name: 'images', title: 'Hinh Anh', type: 'array', of: [{ type: 'image' }] },
    { name: 'price', title: 'Gia', type: 'number' },
    { name: 'originalPrice', title: 'Gia Goc', type: 'number' },
    { name: 'description', title: 'Mo Ta', type: 'text' },
    { name: 'material', title: 'Chat Lieu', type: 'string' },
    { name: 'dimensions', title: 'Kich Thuoc', type: 'string' },
    { name: 'colors', title: 'Mau Sac', type: 'array', of: [{ type: 'string' }] },
    { name: 'badges', title: 'Nhan', type: 'array', of: [{ type: 'string' }] },
    { name: 'isFeatured', title: 'Noi Bat', type: 'boolean' },
    { name: 'isNew', title: 'Moi', type: 'boolean' },
  ],
}
```

### 2. Schema: Category (30min)

`sanity/schemas/category.ts`:
```ts
export const category = {
  name: 'category',
  title: 'Danh Muc',
  type: 'document',
  fields: [
    { name: 'name', title: 'Ten', type: 'string' },
    { name: 'slug', title: 'Slug', type: 'slug', options: { source: 'name' } },
    { name: 'image', title: 'Hinh Anh', type: 'image' },
    { name: 'description', title: 'Mo Ta', type: 'text' },
    { name: 'order', title: 'Thu Tu', type: 'number' },
  ],
}
```

### 3. Schema: Blog Post (30min)

`sanity/schemas/post.ts`:
```ts
export const post = {
  name: 'post',
  title: 'Bai Viet',
  type: 'document',
  fields: [
    { name: 'title', title: 'Tieu De', type: 'string' },
    { name: 'slug', title: 'Slug', type: 'slug', options: { source: 'title' } },
    { name: 'excerpt', title: 'Tom Tat', type: 'text' },
    { name: 'mainImage', title: 'Anh Dai Dien', type: 'image' },
    { name: 'body', title: 'Noi Dung', type: 'array', of: [{ type: 'block' }] },
    { name: 'publishedAt', title: 'Ngay Dang', type: 'datetime' },
  ],
}
```

### 4. Schema: Testimonial (20min)

`sanity/schemas/testimonial.ts`:
```ts
export const testimonial = {
  name: 'testimonial',
  title: 'Danh Gia',
  type: 'document',
  fields: [
    { name: 'name', title: 'Ten', type: 'string' },
    { name: 'avatar', title: 'Avatar', type: 'image' },
    { name: 'content', title: 'Noi Dung', type: 'text' },
    { name: 'rating', title: 'Diem', type: 'number', validation: r => r.min(1).max(5) },
  ],
}
```

### 5. Schema: Site Settings (20min)

`sanity/schemas/siteSettings.ts`:
```ts
export const siteSettings = {
  name: 'siteSettings',
  title: 'Cai Dat',
  type: 'document',
  fields: [
    { name: 'announcement', title: 'Thong Bao', type: 'string' },
    { name: 'heroSlides', title: 'Banner', type: 'array', of: [
      { type: 'object', fields: [
        { name: 'image', type: 'image' },
        { name: 'title', type: 'string' },
        { name: 'subtitle', type: 'string' },
        { name: 'link', type: 'string' },
      ]}
    ]},
  ],
}
```

### 6. GROQ Queries (1h)

`src/lib/queries.ts`:
```ts
export const FEATURED_PRODUCTS = `*[_type == "product" && isFeatured == true][0...8]`
export const CATEGORIES = `*[_type == "category"] | order(order asc)`
export const PRODUCT_BY_SLUG = `*[_type == "product" && slug.current == $slug][0]`
export const PRODUCTS_BY_CATEGORY = `*[_type == "product" && category._ref == $categoryId]`
export const BLOG_POSTS = `*[_type == "post"] | order(publishedAt desc)`
```

## Todo List

- [ ] Create product schema with all fields
- [ ] Create category schema
- [ ] Create blog post schema with portable text
- [ ] Create testimonial schema
- [ ] Create site settings schema (announcement, hero)
- [ ] Write GROQ queries for all data fetching
- [ ] Configure Sanity Studio desk structure
- [ ] Add sample data (2 categories, 4 products)

## Success Criteria

- [ ] All schemas appear in Sanity Studio
- [ ] Can create/edit products with images
- [ ] GROQ queries return expected data
- [ ] Image URLs generate correctly
- [ ] Portable text renders in Astro
