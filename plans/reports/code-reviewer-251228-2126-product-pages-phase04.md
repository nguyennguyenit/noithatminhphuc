# Code Review Report: Phase 04 - Product Pages

**Date:** 2024-12-28
**Reviewer:** code-reviewer
**Scope:** Product pages implementation for Vietnamese furniture e-commerce

---

## Code Review Summary

### Scope
- Files reviewed: 12 files
- Lines analyzed: ~800
- Review focus: Phase 04 product pages implementation
- Build status: PASSED (0 errors, 0 warnings)
- Type check: PASSED (0 errors)

### Overall Assessment

**Quality: GOOD** - Solid implementation following Astro 5 best practices. Code is maintainable, components are reusable, and SSR strategy is appropriate. Minor improvements possible but no critical issues.

---

## Critical Issues

**None found.**

---

## High Priority Findings

### H1. RELATED_PRODUCTS Query Parameter Mismatch
**File:** `src/lib/queries.ts` (line 72) + `src/pages/san-pham/[category]/[slug].astro` (line 71-73)

**Issue:** Query expects `category._ref == $categoryId` but page passes `categorySlug` (slug string, not reference ID).

```groq
// Query expects _ref (document ID)
export const RELATED_PRODUCTS = `*[_type == "product" && category._ref == $categoryId ...

// Page passes slug.current (string)
sanityFetch<RelatedProduct[]>(RELATED_PRODUCTS, {
  categoryId: product.category?.slug?.current,  // <-- This is a slug, not _ref
  currentId: product._id,
})
```

**Impact:** Related products will never load - query returns empty array.

**Fix:** Either:
1. Change query to use slug: `category->slug.current == $categorySlug`
2. Or pass actual `_ref` from product's category reference

### H2. Loose `any[]` Type for Images
**Files:** ProductCard.astro (line 13), ProductImageGallery.astro (line 6), RelatedProducts.astro (line 11)

**Issue:** `images?: any[]` - loses type safety for Sanity image references.

**Impact:** No compile-time validation, potential runtime errors.

**Recommendation:** Define proper SanityImage type or use Sanity's generated types.

### H3. Division by Zero in getDiscountPercentage
**File:** `src/lib/utils.ts` (line 55-58)

**Issue:** While check exists for `!originalPrice`, edge case `originalPrice === 0` passes check but causes division by zero.

```typescript
export function getDiscountPercentage(price: number, originalPrice: number): number {
  if (!originalPrice || originalPrice <= price) return 0;  // 0 is falsy, so covered
  // BUT: negative originalPrice could pass and give weird results
```

**Impact:** Low - unlikely scenario but defensive coding preferred.

---

## Medium Priority Improvements

### M1. Missing Loading States
**Files:** Category page, Product detail page

**Issue:** No loading indicators during client-side filtering. Filter operations are sync but UX could benefit from visual feedback on slower devices.

### M2. Duplicate Product Interface Definitions
**Files:** Multiple pages define same Product interface locally.

- `src/pages/san-pham/index.astro` (lines 19-30)
- `src/pages/san-pham/[category].astro` (lines 22-34)
- `src/pages/san-pham/[category]/[slug].astro` (lines 21-36)

**Recommendation:** Extract to shared `src/types/product.ts` - follows DRY principle.

### M3. Client-Side Filter Script in Category Page
**File:** `src/pages/san-pham/[category].astro` (lines 166-280)

**Issue:** 115 lines of inline JavaScript. While functional, could be extracted to separate file for maintainability.

**Recommendation:** Move to `src/scripts/product-filter.ts` or use Astro component script bundling.

### M4. Hardcoded Fallback Products
**File:** `src/pages/san-pham/[category].astro` (lines 60-65)

**Issue:** Demo/fallback data hardcoded in production code.

```typescript
const fallbackProducts: Product[] = [
  { _id: '1', name: 'Ghe Eames Classic', ... },
  ...
];
```

**Impact:** Should be removed or gated behind development check.

### M5. Missing alt Attribute Fallback
**File:** `ProductImageGallery.astro` (line 98)

```html
<img id="lightbox-image" src="" alt="" .../>  <!-- Empty alt initially -->
```

**Impact:** Minor a11y concern during initial render.

### M6. Filter Sidebar Mobile UX
**File:** `src/pages/san-pham/[category].astro` (lines 171-178)

**Issue:** Mobile filter toggle uses class manipulation for modal behavior instead of proper modal component.

```typescript
sidebar?.classList.toggle('fixed');
sidebar?.classList.toggle('inset-0');
sidebar?.classList.toggle('z-50');
```

**Impact:** Works but no focus trap, no escape key handler for closing, no backdrop.

---

## Low Priority Suggestions

### L1. Consider Image Optimization
ProductCard uses Sanity's URL builder with fixed 400x400 dimensions. Consider:
- Using `srcset` for responsive images
- Astro's built-in Image component for further optimization

### L2. FilterSection Script Hoisting
**File:** `FilterSection.astro` (lines 34-46)

Script runs for every FilterSection instance. Consider `is:inline` or moving to page-level script.

### L3. Console Logging
No production console.log statements found - good.

### L4. Price Formatting Consistency
`formatPrice()` utility used consistently across components - good pattern.

---

## Positive Observations

1. **Component Reusability** - ProductCard used in 3 different contexts (listing, category, related)
2. **Accessibility** - Breadcrumb has `aria-label`, proper `sr-only` text, keyboard navigation in lightbox
3. **Progressive Enhancement** - Filters work without JS via server-rendered products
4. **Error Handling** - 404 redirects for missing category/product
5. **Performance** - Lazy loading on product images, `prerender = false` for dynamic pages
6. **KISS Principle** - Simple, readable code without over-engineering
7. **Vietnamese Localization** - Consistent use of Vietnamese text throughout
8. **Responsive Design** - Mobile-first approach with proper breakpoints

---

## Security Audit

| Check | Status |
|-------|--------|
| XSS via user input | PASS - No raw HTML injection |
| URL parameter injection | PASS - Params used in GROQ queries (parameterized) |
| Sensitive data exposure | PASS - No secrets in client code |
| CORS | N/A - No API endpoints created |
| Input validation | PASS - Sanity handles validation |

---

## YAGNI/KISS/DRY Analysis

| Principle | Assessment |
|-----------|------------|
| YAGNI | PASS - No unused features |
| KISS | PASS - Straightforward implementation |
| DRY | PARTIAL - Product interfaces duplicated (see M2) |

---

## Architecture Compliance

- Follows Astro component-based structure
- Proper separation of concerns (queries in lib/, components modular)
- Consistent file naming (kebab-case for files, PascalCase for components)
- Slots used correctly in layouts

---

## Recommended Actions

1. **[HIGH]** Fix RELATED_PRODUCTS query parameter mismatch
2. **[MEDIUM]** Extract shared Product type to `src/types/`
3. **[MEDIUM]** Remove or gate fallback products behind dev flag
4. **[LOW]** Consider extracting filter script to separate file

---

## Metrics Summary

| Metric | Value |
|--------|-------|
| Build | PASS |
| Type Check | 0 errors |
| Critical Issues | 0 |
| High Priority | 3 |
| Medium Priority | 6 |
| Low Priority | 4 |

---

## Unresolved Questions

1. Is the RELATED_PRODUCTS query intentionally broken for demo purposes, or is this a bug that needs fixing before launch?
2. Should fallback products remain for empty-state demos, or should they be removed for production?
