# Design Guidelines - Nội Thất Minh Phúc

> **Related**: See [wireframes.md](./wireframes.md) for page layouts and component specifications.

## Brand Identity
**Style**: Scandinavian Warm - cozy, natural, inviting
**Target**: Vietnamese homeowners, cafe/restaurant owners
**Personality**: Trustworthy, quality-focused, modern yet warm
**Design Pattern**: Hero-centric + Social Proof + Feature Showcase

## Color System

### Primary Palette
| Name | Hex | Tailwind | Usage |
|------|-----|----------|-------|
| Walnut | `#5D4037` | `walnut-700` | Primary CTA, headers |
| Oak Light | `#D7CCC8` | `oak-200` | Backgrounds, cards |
| Cream | `#FAF8F5` | `cream-50` | Page background |
| Charcoal | `#3E3E3E` | `charcoal-800` | Body text |

### Accent Colors
| Name | Hex | Tailwind | Usage |
|------|-----|----------|-------|
| Sage | `#8BA888` | `sage-500` | Success, eco badges |
| Terracotta | `#C67B5C` | `terra-500` | Sale tags, warnings |
| Sand | `#E8E0D5` | `sand-100` | Dividers, borders |

### Semantic Colors
```css
--success: #8BA888;  /* sage */
--warning: #C67B5C;  /* terracotta */
--error: #C75050;
--info: #6B9AC4;
```

## Typography

### Font Family
**Primary**: Be Vietnam Pro (Google Fonts - full Vietnamese support)
```css
font-family: 'Be Vietnam Pro', system-ui, sans-serif;
```

### Type Scale (rem)
| Level | Size | Weight | Line Height | Usage |
|-------|------|--------|-------------|-------|
| Display | 3rem (48px) | 700 | 1.1 | Hero headlines |
| H1 | 2.25rem (36px) | 600 | 1.2 | Page titles |
| H2 | 1.75rem (28px) | 600 | 1.3 | Section headers |
| H3 | 1.25rem (20px) | 500 | 1.4 | Card titles |
| Body | 1rem (16px) | 400 | 1.6 | Paragraphs |
| Small | 0.875rem (14px) | 400 | 1.5 | Captions, meta |
| Tiny | 0.75rem (12px) | 500 | 1.4 | Badges, labels |

### Vietnamese Examples
- Hero: "Noi that dep, gia tot"
- Subhead: "Thiet ke Bac Au, chat luong Viet Nam"
- Body: "Ghe an go soi tu nhien, boc nem vai lanh cao cap"

## Spacing System
Base unit: 8px

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Icon gaps |
| sm | 8px | Inline spacing |
| md | 16px | Component padding |
| lg | 24px | Section gaps |
| xl | 32px | Card padding |
| 2xl | 48px | Section margins |
| 3xl | 64px | Page sections |

## Components

### Buttons
```
Primary:   bg-walnut-700 text-white hover:bg-walnut-800 px-6 py-3 rounded-lg
Secondary: border-2 border-walnut-700 text-walnut-700 hover:bg-oak-200
Ghost:     text-walnut-700 hover:bg-sand-100 underline-offset-4
```
- Min height: 48px (touch-friendly)
- Border radius: 8px (rounded-lg)

### Cards
```
Product:   bg-white rounded-2xl shadow-sm hover:shadow-md p-4
           Image: aspect-[4/3] rounded-xl
           Title: text-lg font-medium text-charcoal-800
           Price: text-xl font-semibold text-walnut-700

Category:  bg-oak-200 rounded-2xl p-6 hover:bg-sand-100
```

### Forms
```
Input:     border border-sand-100 rounded-lg px-4 py-3
           focus:ring-2 focus:ring-walnut-700/20 focus:border-walnut-700
Label:     text-sm font-medium text-charcoal-800 mb-2
Error:     text-sm text-error mt-1
```

### Badges
```
Sale:      bg-terra-500 text-white text-xs font-medium px-2 py-1 rounded
New:       bg-sage-500 text-white text-xs font-medium px-2 py-1 rounded
Stock:     bg-sand-100 text-charcoal-800 text-xs px-2 py-1 rounded
```

## Icons
- **Style**: Outlined, 1.5px stroke
- **Library**: Lucide Icons (recommended)
- **Sizes**: 16px (inline), 20px (buttons), 24px (nav), 32px (features)
- **Color**: Inherit from text or walnut-700

## Images
- **Style**: Natural light, lifestyle photography
- **Aspect ratios**: 4:3 (products), 16:9 (banners), 1:1 (thumbnails)
- **Treatment**: Warm color grading, slight desaturation
- **Fallback**: Oak-200 background with furniture icon

## Animation
```css
--duration-fast: 150ms;
--duration-normal: 250ms;
--duration-slow: 400ms;
--easing: cubic-bezier(0.4, 0, 0.2, 1);
```

### Principles
- Subtle, purposeful motion
- Hover: scale(1.02) for cards, opacity transitions for images
- Page transitions: fade + slight Y translate
- Respect `prefers-reduced-motion`

## Responsive Breakpoints
| Name | Min Width | Container |
|------|-----------|-----------|
| sm | 640px | 100% |
| md | 768px | 100% |
| lg | 1024px | 1024px |
| xl | 1280px | 1200px |

## Tailwind Config Snippet
```js
theme: {
  extend: {
    colors: {
      walnut: { 700: '#5D4037', 800: '#4E342E' },
      oak: { 200: '#D7CCC8' },
      cream: { 50: '#FAF8F5' },
      charcoal: { 800: '#3E3E3E' },
      sage: { 500: '#8BA888' },
      terra: { 500: '#C67B5C' },
      sand: { 100: '#E8E0D5' },
    },
    fontFamily: {
      sans: ['Be Vietnam Pro', 'system-ui', 'sans-serif'],
    },
    borderRadius: {
      '2xl': '1rem',
    },
  },
}
```

## Accessibility
- Color contrast: WCAG AA (4.5:1 body, 3:1 large text)
- Focus rings: 2px walnut-700 with offset
- Touch targets: min 44x44px
- Alt text: Required for all product images

## UX Best Practices

### Animation Guidelines
| Rule | Do | Don't |
|------|----|----|
| Reduced motion | Check `prefers-reduced-motion` | Ignore accessibility settings |
| Easing | `ease-out` for entering, `ease-in` for exiting | `linear` for UI transitions |
| Duration | 150-300ms for micro-interactions | >500ms for simple hover states |
| Continuous animation | Use only for loading indicators | Use for decorative elements |

### Interaction Patterns
| Element | Hover | Focus | Active |
|---------|-------|-------|--------|
| Cards | `shadow-md`, `scale(1.02)` on image | `ring-2 ring-walnut-700/20` | - |
| Buttons | Darken 10% | `ring-2 ring-offset-2` | `scale(0.98)` |
| Links | Underline | `ring-2` | Color change |
| Inputs | `border-walnut-700` | `ring-2 ring-walnut-700/20` | - |

### Loading States
- **Skeleton**: `bg-sand-100 animate-pulse rounded`
- **Button loading**: Disable + spinner, keep width stable
- **Image loading**: Blur placeholder → sharp transition
- **Page transitions**: Fade + slight Y translate (12px)

### Common Issues to Avoid
- ❌ Emoji as UI icons (use Lucide SVG icons)
- ❌ Missing `cursor-pointer` on interactive cards
- ❌ Scale transforms that shift layout on hover
- ❌ z-index: 9999 (use scale: 10, 20, 30, 40, 50)
- ❌ Same padding all screen sizes (use responsive: `px-4 md:px-6 lg:px-8`)
- ❌ Large images on mobile (use `srcset` and lazy loading)

## Page Structure Reference

| Page | Sections |
|------|----------|
| Home | Hero → USP → Categories → Featured Products → Collection → Testimonials → Blog → CTA |
| Products | Breadcrumb → Header → Sidebar Filters + Grid → Pagination |
| Product Detail | Breadcrumb → Gallery + Info → Tabs (Description/Specs/Reviews) → Related |
| Blog | Hero → Category Filter → Featured → Grid → Pagination |
| Blog Post | Header → Featured Image → Article Content → Share → Related |
| Contact | Hero → Form + Info → Map |
