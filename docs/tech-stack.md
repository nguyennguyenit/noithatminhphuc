# Tech Stack - Nội Thất Minh Phúc

## Core Technologies

| Category | Technology | Version | Purpose |
|----------|------------|---------|---------|
| Framework | Astro | 5.x | Static site generation, islands architecture |
| CMS | Sanity | v3 | Headless CMS for products/blog |
| Forms | Formspree | - | Contact form handling |
| Hosting | Vercel | - | Deployment, CDN, edge network |
| Styling | Tailwind CSS | 4.x | Utility-first CSS |

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Vercel (CDN/Edge)                      │
├─────────────────────────────────────────────────────────────┤
│                    Astro Static Site                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │   Pages     │  │ Components  │  │    Content (MD)     │  │
│  │  - Home     │  │  - Header   │  │  - Blog posts       │  │
│  │  - Products │  │  - Footer   │  │  - Static content   │  │
│  │  - Contact  │  │  - Cards    │  └─────────────────────┘  │
│  │  - Blog     │  │  - Forms    │                           │
│  └─────────────┘  └─────────────┘                           │
├─────────────────────────────────────────────────────────────┤
│              External Services                               │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  Sanity     │  │ Formspree   │  │  Image CDN          │  │
│  │  (Products) │  │ (Forms)     │  │  (Sanity/Vercel)    │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## Dependencies

### Production
- `astro` - Web framework
- `@astrojs/tailwind` - Tailwind integration
- `@astrojs/sitemap` - Sitemap generation
- `@sanity/astro` - Sanity integration
- `@sanity/image-url` - Image URL builder
- `@portabletext/react` - Rich text rendering

### Development
- `typescript` - Type safety
- `@astrojs/check` - Type checking
- `sanity` - Sanity Studio (embedded)

## SEO Features
- Sitemap XML auto-generation
- robots.txt configuration
- Schema.org structured data (Product, LocalBusiness, BreadcrumbList)
- Open Graph / Twitter Cards
- Canonical URLs
- Meta tags optimization

## Performance Targets
- LCP < 2.5s
- FID < 100ms
- CLS < 0.1
- Lighthouse score > 90

## Styling Approach
- **Design Style**: Scandinavian warm
- **Primary Font**: Be Vietnam Pro (Vietnamese support)
- **Colors**: Warm neutrals, wood tones, sage green accents
- **Spacing**: 8px base unit system
