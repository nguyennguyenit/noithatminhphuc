# Codebase Summary

This document provides a high-level overview of the Noithatminhphuc codebase, summarizing its key components, technologies, and structure.

## Project Overview

"Noi That Minh Phuc" is an e-commerce platform specializing in Vietnamese furniture. The project utilizes Astro for the frontend, Tailwind CSS for styling, TypeScript for type safety, and Sanity.io as the headless CMS for managing product data, categories, blog posts, testimonials, and site settings.

## Core Technologies:
- **Astro**: Main framework for building the website.
- **Sanity.io**: Headless CMS for content management.
- **Tailwind CSS**: Utility-first CSS framework for styling.
- **TypeScript**: For type safety and better developer experience.

## Codebase Structure:

The project follows a standard Astro project structure with a focus on modularity and reusability.

- `src/pages/`: Astro pages defining the main routes of the application.
- `src/components/`: Reusable UI components.
    - `src/components/home/`: Components specific to the homepage.
    - `src/components/blog/`: Components specific to the blog section.
    - `src/components/common/`: Generic, reusable components.
- `src/layouts/`: Astro layouts for consistent page structure.
- `src/lib/`: Utility functions, API clients, and helper modules.
- `src/styles/`: Global styles and Tailwind CSS configuration.
- `src/assets/`: Static assets like images.

## Sanity Schemas (Phase 02 Completion)

The following Sanity schemas have been implemented and completed in Phase 02, utilizing Vietnamese labels for better content management experience:

-   **`src/sanity/schemas/product.ts`**: Defines the schema for product documents. This includes fields for product name, description, images, pricing, category references, and other product-specific attributes.
-   **`src/sanity/schemas/category.ts`**: Defines the schema for product categories, allowing for hierarchical organization of products. Includes fields for category name and an optional parent category reference.
-   **`src/sanity/schemas/post.ts`**: Defines the schema for blog posts. This includes fields for title, slug, author, publication date, main image, and a portable text editor for rich content.
-   **`src/sanity/schemas/testimonial.ts`**: Defines the schema for customer testimonials. Includes fields for customer name, rating, testimonial content, and a reference to an optional product.
-   **`src/sanity/schemas/site-settings.ts`**: A singleton document schema for managing global site settings such as contact information, social media links, and other configurable parameters.
-   **`src/sanity/schemas/index.ts`**: This file acts as a barrel export for all defined schemas, making them easily accessible within the Sanity Studio configuration.

### GROQ Queries (`src/lib/queries.ts`)

GROQ (Graph-Relational Object Queries) queries are used to fetch data from Sanity. The `src/lib/queries.ts` file contains optimized queries, often utilizing projections to retrieve only the necessary data, improving performance and reducing payload size for data fetching operations across the application.

### Sanity Studio Configuration

-   **`src/sanity/desk-structure.ts`**: This file customizes the navigation structure of the Sanity Studio. It organizes the document types into a user-friendly interface, making content management intuitive.
-   **`sanity.config.ts`**: The main configuration file for Sanity Studio. It registers all the defined schemas and sets up the desk structure, ensuring that the content models are recognized and usable within the CMS.

## Core Pages and Components (Phase 03 - Core Pages Update):

### Pages:
- `/index.astro`: The main homepage of the application.
- `/lien-he.astro`: Contact page for user inquiries. Rendered on demand; the form posts to `FORMSPREE_ENDPOINT` (see `docs/deployment-guide.md`).
- `/bo-suu-tap.astro`: Collections page listing the product categories from Sanity.
- `/blog/index.astro`: Listing page for all blog posts.
- `/blog/[slug].astro`: Dynamic page for individual blog posts.

### Lead and navigation helpers:
- `src/lib/lead-endpoint.ts`: `getLeadEndpoint()` reads and validates `FORMSPREE_ENDPOINT` for the contact form and the footer newsletter.
- `src/lib/navigation.ts`: `getNavCategories()` builds the header/footer category menu (Sanity categories plus planned ones not yet in the CMS, one fetch per request); `PLANNED_CATEGORIES` also backs the empty-state category pages.

### Components:
- `src/components/home/AboutIntroSection.astro`: Introduces the company or brand on the homepage.
- `src/components/home/CategoryGridSection.astro`: Displays a grid of product categories on the homepage.
- `src/components/home/FeaturedProductsSection.astro`: Showcases featured products on the homepage.
- `src/components/home/WhyChooseUsSection.astro`: Highlights reasons to choose the company's services/products.
- `src/components/home/TestimonialsSection.astro`: Displays customer testimonials on the homepage.
- `src/components/home/BlogPreviewSection.astro`: Shows a preview of recent blog posts on the homepage.
- `src/components/home/CtaSection.astro`: A call-to-action section on the homepage.

This summary will be updated as the project evolves, reflecting changes in codebase structure, new features, and technical decisions.

## Product Pages and Components (Phase 04 - Product Pages Implementation):

### Pages:
- `/san-pham/index.astro`: The main listing page for all products.
- `/san-pham/[category].astro`: Dynamic page for product categories, including filtering capabilities.
- `/san-pham/[category]/[slug].astro`: Dynamic page for individual product details.

### Components:
- `src/components/product/ProductCard.astro`: Reusable card component for displaying product information with badges.
- `src/components/common/Breadcrumb.astro`: Navigation component displaying the current page's hierarchy.
- `src/components/product/FilterSection.astro`: Collapsible section for product filters.
- `src/components/product/ProductFilterSidebar.astro`: Comprehensive sidebar for product filtering.
- `src/components/product/ProductImageGallery.astro`: Image gallery with lightbox functionality for product images.
- `src/components/product/ProductSpecsTable.astro`: Table displaying detailed product specifications.
- `src/components/product/RelatedProducts.astro`: Carousel component to display related products.

### Utilities:
- `src/lib/utils.ts`: Added `getDiscountPercentage` utility function.
- `src/lib/queries.ts`: Added `RELATED_PRODUCTS` GROQ query.

## SEO Optimization (Phase 05 Completion):

### Schema.org Structured Data:
- **Organization** (`src/pages/index.astro`, built by `organizationJsonLd` in `src/lib/seo/json-ld.ts`): Homepage only; name, url, logo, telephone. No LocalBusiness/FurnitureStore, no address, no openingHours: there is no showroom, and the warehouse/advice hours (8h–20h / 8h–21h) are shown only in the UI (footer, `/lien-he`) because no weekdays are confirmed. `tests/dist/dist-seo.test.mjs` forbids those fields.
- **Product Schema** (`src/pages/san-pham/[category]/[slug].astro`, `productJsonLd`): name, image, description, url, and one `Offer` (price from, VND, url, new condition). No brand, availability, sku or ratings (forbidden in `dist-seo`).
- **BreadcrumbList** (`src/components/common/Breadcrumb.astro`): Navigation breadcrumbs include schema markup for improved search results display.

### Sitemap Configuration (`astro.config.mjs`):
- Vietnamese i18n locales (`vi-VN`)
- Weekly change frequency
- Priority 0.7 for all pages
- Filters out `/studio` from sitemap

### robots.txt (`public/robots.txt`):
- Allows all crawlers
- Blocks `/studio/` and `/api/` routes
- Points to sitemap at `/sitemap-index.xml`

### Image Optimization (`src/lib/sanity.ts`):
- `urlFor()`: Auto WebP format conversion, quality 80
- `urlForThumb()`: Thumbnails at width 400, quality 75
- `urlForLarge()`: Large images at width 1200, quality 85

### Performance Optimizations:
- **Lazy Loading**: Thumbnail images in `ProductImageGallery.astro` use `loading="lazy"` attribute
- **Hero Image**: Uses `loading="eager"` for above-the-fold content

### Analytics (`src/layouts/BaseLayout.astro`):
- Google Analytics 4 integration via `PUBLIC_GA4_ID` environment variable
- Conditional loading (only renders if GA4_ID is set)