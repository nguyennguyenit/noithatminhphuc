# Code Standards and Implementation Guidelines

## 1. Codebase Structure Documentation

The project follows a modular and component-based structure, leveraging Astro's capabilities for efficient development and maintainability.

```
/src
├── assets/                  # Static assets like images, fonts, icons
├── components/              # Reusable Astro components
│   ├── blog/                # Blog specific components
│   ├── common/              # Common UI components (buttons, cards, etc.)
│   ├── home/                # Homepage specific sections/components
│   └── product/             # Product specific components (cards, filters, galleries)
│   └── layouts/             # Astro layouts for consistent page structure
├── config/                  # Configuration files (e.g., Sanity, site metadata)
├── content/                 # Sanity content schemas (if managed locally)
├── lib/                     # Utility functions, API clients, helpers
│   └── sanity.ts            # Sanity client and GROQ queries
├── pages/                   # Astro pages (routes)
│   ├── api/                 # API endpoints (if any)
│   ├── blog/                # Blog listing and individual post pages
│   ├── san-pham/            # Product listing and detail pages
│   ├── index.astro          # Homepage
│   └── lien-he.astro        # Contact page
└── styles/                  # Global styles, Tailwind CSS configuration
```

### 1.1 Clear Architectural Patterns
- **Astro Components**: Use `.astro` files for UI components, leveraging Astro's partial hydration for performance.
- **Sanity for Content**: All dynamic content is fetched from Sanity.io. Data fetching logic is encapsulated in `src/lib/sanity.ts` or within the `.astro` pages/components themselves using `fetch` or `await SanityClient.fetch()`.
- **Modularity**: Components are designed to be small, single-purpose, and reusable.

## 2. Error Handling Patterns and Best Practices

- **Sanity Data Fetching**: Implement `try-catch` blocks or use optional chaining (`?.`) when fetching data from Sanity to gracefully handle cases where data might be missing or malformed.
- **Form Submissions**: For contact forms or other user inputs, implement client-side validation and display clear error messages. Server-side validation should also be in place for any API endpoints.
- **Asynchronous Operations**: All asynchronous operations (e.g., API calls) should include error handling to prevent application crashes and provide informative feedback to the user.

## 3. API Design Guidelines and Conventions

- **Sanity.io GROQ**: When querying Sanity, use descriptive GROQ queries.
- **RESTful Principles (if applicable)**: For any custom API endpoints (`src/pages/api/*`), adhere to RESTful principles:
    - Use meaningful resource names (e.g., `/api/products`, `/api/blog-posts`).
    - Use standard HTTP methods (GET, POST, PUT, DELETE).
    - Return consistent JSON responses, including error messages.

## 4. Testing Strategies and Coverage Requirements

- **No specific testing framework is currently integrated.**
- **Manual Testing**: Thorough manual testing is required for all new features and bug fixes across different browsers and device sizes.
- **Visual Regression Testing (Future)**: Consider integrating tools like Playwright or Cypress for visual regression and end-to-end testing in the future.

## 5. Security Protocols and Compliance Requirements

- **Sanity API Keys**: Store Sanity API tokens (if used for write operations) securely as environment variables and never expose them in client-side code. Read-only API keys can be exposed.
- **Input Sanitization**: Always sanitize user inputs to prevent XSS attacks.
- **Dependency Management**: Regularly update project dependencies to patch known vulnerabilities. Use `npm audit` or `yarn audit`.
- **Environment Variables**: Use `.env` files for sensitive configuration and ensure they are not committed to version control.

## 6. Naming Conventions

- **Files and Folders**: `kebab-case` (e.g., `about-intro-section.astro`, `featured-products-section.astro`).
- **Astro Components**: `PascalCase` for component names in `.astro` files (e.g., `<AboutIntroSection />`).
- **TypeScript Variables/Functions**: `camelCase`.
- **CSS Classes (Tailwind)**: Leverage Tailwind's utility classes. Custom CSS classes (if any) should follow `kebab-case`.

## 7. Formatting

- Use Prettier for consistent code formatting. A `.prettierrc` file should be configured at the project root.
- Adhere to ESLint rules for code quality. A `.eslintrc` file should be configured at the project root.

## 8. Documentation

- All significant components, utility functions, and API endpoints should have clear comments explaining their purpose, parameters, and return values.
- README files should be updated with setup instructions and project overview.
- The `./docs` directory should contain comprehensive documentation as outlined in `CLAUDE.md`.