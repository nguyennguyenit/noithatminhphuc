---
phase: 01
title: "Project Setup"
effort: 4h
status: pending
---

# Phase 01: Project Setup

## Context

Initialize Astro 5.x project with Sanity v3, Tailwind CSS, and configure for Vietnamese furniture e-commerce.

## Overview

- Create Astro project with TypeScript
- Configure Tailwind with Scandinavian color palette
- Set up Sanity Studio integration
- Configure Vercel deployment
- Establish base layout and components

## Requirements

- Node.js 20+
- pnpm package manager
- Sanity account (sanity.io)
- Vercel account
- Formspree account

## Implementation Steps

### 1. Initialize Astro Project (30min)

```bash
pnpm create astro@latest . --template minimal --typescript strict
pnpm add @astrojs/tailwind @astrojs/sitemap
pnpm add -D typescript @astrojs/check
```

### 2. Configure Tailwind (30min)

Create `tailwind.config.mjs`:
```js
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        wood: { 50: '#FAF7F4', 400: '#B8956E', 600: '#8B7355', 800: '#5C4A3A' },
        sage: { 100: '#E8EDE6', 400: '#9CAF88', 600: '#7A9568' },
        cream: '#FDF8F3',
      },
      fontFamily: {
        sans: ['Be Vietnam Pro', 'sans-serif'],
      },
    },
  },
}
```

### 3. Install Sanity Integration (1h)

```bash
pnpm add @sanity/astro @sanity/client @sanity/image-url sanity
pnpm add @portabletext/react
```

Create `sanity.config.ts` for embedded Studio.

### 4. Project Structure (30min)

```
src/
├── components/
│   ├── layout/
│   │   ├── Header.astro
│   │   ├── Footer.astro
│   │   └── TopBar.astro
│   ├── ui/
│   │   ├── Button.astro
│   │   └── Card.astro
│   └── sections/
├── layouts/
│   └── BaseLayout.astro
├── pages/
│   ├── index.astro
│   └── studio/[...slug].astro
├── lib/
│   ├── sanity.ts
│   └── utils.ts
└── styles/
    └── global.css
```

### 5. Base Layout (1h)

Create `BaseLayout.astro`:
- HTML lang="vi"
- Be Vietnam Pro font
- Global styles
- SEO meta tags slot
- Header + Footer slots

### 6. Environment Setup (30min)

Create `.env.example`:
```
PUBLIC_SANITY_PROJECT_ID=
PUBLIC_SANITY_DATASET=production
PUBLIC_SANITY_API_VERSION=2024-01-01
FORMSPREE_ENDPOINT=
```

## Todo List

- [ ] Initialize Astro 5.x with TypeScript
- [ ] Configure Tailwind with custom colors
- [ ] Set up Sanity client + Studio route
- [ ] Create base layout with Vietnamese support
- [ ] Configure environment variables
- [ ] Set up Vercel config (`vercel.json`)
- [ ] Add Be Vietnam Pro font

## Success Criteria

- [ ] `pnpm dev` starts without errors
- [ ] Tailwind classes apply correctly
- [ ] Sanity Studio accessible at /studio
- [ ] Base layout renders with header/footer
- [ ] TypeScript builds without errors
