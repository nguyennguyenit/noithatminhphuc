# Codebase Summary

This document provides a summary of the codebase for the "Noi That Minh Phuc" Vietnamese furniture e-commerce site, with a focus on the Sanity.io content management system schemas.

## Project Overview

"Noi That Minh Phuc" is an e-commerce platform specializing in Vietnamese furniture. The project utilizes Astro for the frontend, Tailwind CSS for styling, TypeScript for type safety, and Sanity.io as the headless CMS for managing product data, categories, blog posts, testimonials, and site settings.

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

These schema implementations and associated configurations provide a robust content management foundation for the "Noi That Minh Phuc" e-commerce platform.