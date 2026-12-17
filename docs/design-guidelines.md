# Design Guidelines - Nội Thất Minh Phúc

> **Related**: See [wireframes.md](./wireframes.md) for page layouts and component specifications.

## Brand Identity
**Style**: simple, modern and warm: cream page, earth-brown brand and text, honey-yellow buttons (60 / 30 / 10).
**Target**: café, trà sữa and quán vỉa hè owners buying furniture for their shop.
**Source of truth**: the tokens in `src/styles/global.css` (`@theme`); this page summarises them.

### Logo
- The armchair (dark brown frame, honey seat) on the left, "NỘI THẤT" (Be Vietnam Pro 600, wide letter spacing) above "MINH PHÚC" (Be Vietnam Pro 800), both in capitals: the same family as the rest of the site. The chair is the owner's picture, used as it is: do not redraw or trace it.
- Header and footer: `src/components/layout/Logo.astro` shows `public/images/logo-minh-phuc-ngang.png` (light backgrounds) or `public/images/logo-minh-phuc-ngang-nen-toi.png` (cream chair frame and text, honey "NỘI THẤT", for the footer). Both are 585 × 144 px, shown 36 px high on mobile and 44 px on desktop.
- Other files: `public/favicon.svg` (the chair alone, a 64 px picture inside the SVG), `public/apple-touch-icon.png` (180 px, cream background), `public/images/logo-minh-phuc.png` (square 1024 px, chair above the name, JSON-LD logo), `public/images/og-noi-that-minh-phuc.jpg` (1200 × 630 link preview).
- Files under `/images/` are cached for a year (`public/_headers`): a changed logo needs a new file name, or returning visitors keep the old one.

## Color System
| Token | Hex | Usage |
|-------|-----|-------|
| `cream` | `#FFFDF8` | page background (the 60 %) |
| `surface` | `#FFFFFF` | cards, alternating sections, inputs |
| `sand` | `#F7EFE4` | soft blocks (service band, chips) |
| `oak` | `#F3ECE2` | product image tiles, equal to the studio photo backdrop |
| `brand` | `#59351F` | earth brown (the 30 %): eyebrows, links, active category pill, top bar |
| `ink` / `ink-deep` | `#3B2416` / `#3E2415` | text and dark blocks / footer |
| `ink-muted` / `ink-subtle` | `#5E4A3D` / `#705D50` | descriptions / captions |
| `line` / `line-strong` | `#EFE6DA` / `#DFD2C2` | borders |
| `honey` / `on-honey` | `#FFCA42` / `#3A2214` | honey yellow (the 10 %): primary buttons and highlights / text on them |

## Typography
Be Vietnam Pro only (self-hosted with `@fontsource`, 400–700). Headings (`.heading-display`): semibold, tracking −0.03em, balanced wrapping. Sizes: `text-hero` 60 px, `text-display` 52 px, `text-h1` 40 px, `text-h2` 30 px, `text-h3` 22 px; mobile headings 28–38 px.

## Components
- **Buttons** (`.btn`): 48 px high, pill. `.btn-primary` honey with dark brown text, hover a deeper honey; `.btn-outline` white with a light border, hover brand border; `.btn-light` / `.btn-outline-light` on dark blocks.
- **Section heading row**: `.eyebrow` + heading on the left, `.section-link` ("Xem tất cả →") on the right.
- **Product card**: square photo on `oak`, rounded 10 px, slight zoom on hover; title in `ink-muted`, price in `ink` semibold; small outline "Nhận báo giá" button.
- **Cards** (reasons, shop types): white or cream, 1 px `line` border, radius 16 px, no shadow; hover darkens the border.
- **Header**: sticky, thin brown utility bar, one row with logo, category pills (active = brown pill) and actions.
- **Dark quote block**: rounded ink panel inside the page container.
- No empty image placeholders on a page: a block without a real photo is drawn as text.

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
