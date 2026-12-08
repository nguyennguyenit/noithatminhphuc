# Project Overview and Product Development Requirements (PDR)

> **Current state on `main`:** the product catalog is read from Pancake POS at build time. Sanity.io was removed in PR #5 (merged 2026-12-03 08:25 Asia/Saigon). The site deploys as a Cloudflare Worker (PR #12, merged 2026-12-03 08:40 Asia/Saigon). The entries below are historical and describe an earlier design.


## 1. Project Overview

Noithatminhphuc is a modern e-commerce platform built with Astro, Sanity, Tailwind CSS, and TypeScript. The platform aims to provide a seamless online shopping experience for furniture and home decor products, with a focus on performance, scalability, and maintainability.

### Key Features:
- Product Catalog
- Blog functionality
- Contact forms
- Responsive design for various devices
- Content management via Sanity.io

## 2. Product Development Requirements (PDR)

### 2.1 Functional Requirements

- **Homepage**: Display featured products, categories, blog previews, testimonials, and a call-to-action.
- **Product Listing**: Browse products by categories with filtering and sorting options.
- **Product Detail Page**: Show detailed product information, images, pricing, and "Add to Cart" functionality.
- **Blog**: Display a list of blog posts and individual blog post pages.
- **Contact Page**: Provide a contact form for user inquiries.
- **Content Management**: All dynamic content (products, blog posts, categories, etc.) should be manageable through Sanity.io.
- **Responsive Design**: The entire application must be fully responsive and optimized for desktop, tablet, and mobile devices.

### 2.2 Non-Functional Requirements

- **Performance**:
    - Fast page load times (Lighthouse score > 90 for performance).
    - Optimized image loading and lazy loading where appropriate.
    - Efficient data fetching from Sanity.io.
- **Scalability**:
    - Architecture designed to handle increasing traffic and product catalog size.
    - Sanity.io for content management provides inherent scalability for content.
- **Security**:
    - Secure data handling and API interactions.
    - Protection against common web vulnerabilities (e.g., XSS, CSRF).
- **Maintainability**:
    - Clean, well-structured codebase following established coding standards.
    - Comprehensive documentation for development and deployment.
    - Easy to extend and add new features.
- **Usability**:
    - Intuitive navigation and user interface.
    - Clear and concise content.

### 2.3 Technical Constraints and Dependencies

- **Framework**: Astro 5 (or later)
- **CMS**: Sanity.io (v3 or later)
- **Styling**: Tailwind CSS
- **Language**: TypeScript
- **Deployment**: To be determined (e.g., Netlify, Vercel, Cloudflare Pages)

### 2.4 Acceptance Criteria

- All functional requirements are implemented and thoroughly tested.
- All non-functional requirements are met as specified.
- The application is deployed and accessible to users.
- Content can be easily managed and updated via Sanity.io.

### 2.5 Implementation Guidance and Architectural Decisions

- **Component-based architecture**: Utilize Astro components for modular and reusable UI elements.
- **Data Fetching**: Use Sanity.io GROQ queries for efficient data retrieval.
- **Static Site Generation (SSG)**: Leverage Astro's SSG capabilities for optimal performance where possible.
- **Dynamic Routing**: Implement dynamic routing for blog posts and product pages.
- **Environment Variables**: Use environment variables for sensitive information (e.g., Sanity project ID, dataset).

### 2.6 Requirement Changes and Version History

- **Initial Version (2025-12-28)**: Basic project structure, initial functional and non-functional requirements.
- **Phase 03 - Core Pages (2025-12-28)**: Implementation of core pages (`index`, `lien-he`, `blog`, `blog/[slug]`) and associated components.
- **Phase 04 - Product Pages (2025-12-28)**: Implementation of product listing (`san-pham`, `san-pham/[category]`) and detail pages (`san-pham/[category]/[slug]`) with filtering and related product functionalities.