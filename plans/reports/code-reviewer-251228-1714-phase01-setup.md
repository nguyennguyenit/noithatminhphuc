# Code Review: Phase 01 Setup

**Date:** 2025-12-28 | **Reviewer:** code-reviewer | **ID:** aa4f13c

## Scope
- Files reviewed: 13 files
- Focus: Security, Performance, Architecture, TypeScript, Accessibility

## Overall Assessment
**PASS** - Phase 01 setup is solid. No critical issues. Minor improvements recommended.

---

## Critical Issues
None found.

---

## High Priority

### 1. Missing CSP Header (Security)
**File:** `/home/plateau/Desktop/Claude Code/noithatminhphuc/vercel.json`
- Content Security Policy header missing
- External fonts (Google Fonts) loaded without CSP
- **Risk:** XSS mitigation reduced

### 2. Newsletter Form Action (Security)
**File:** `/home/plateau/Desktop/Claude Code/noithatminhphuc/src/components/layout/Footer.astro` (line 112)
```html
<form class="space-y-3" action="#" method="POST">
```
- Form action="#" with POST - no actual handler
- **Fix:** Add Formspree endpoint or remove form until implemented

### 3. Hero Image Missing width/height (Performance)
**File:** `/home/plateau/Desktop/Claude Code/noithatminhphuc/src/pages/index.astro` (line 52-57)
```astro
<img src="/images/hero-living-room.jpg" ... />
```
- Missing width/height attributes causes layout shift (CLS)
- **Fix:** Add explicit dimensions

---

## Medium Priority

### 4. Placeholder Sanity Project ID
**Files:** `astro.config.mjs`, `sanity.config.ts`, `src/lib/sanity.ts`
- Using fallback 'placeholder' will cause runtime errors
- Expected for setup phase, but should fail gracefully

### 5. API Version Mismatch Risk
- Using `apiVersion: '2024-01-01'` - hardcoded
- Consider using dynamic date or env var for consistency

### 6. Mobile Menu A11y
**File:** `/home/plateau/Desktop/Claude Code/noithatminhphuc/src/components/layout/Header.astro`
- Mobile menu toggle lacks `aria-expanded` state
- Keyboard navigation not implemented for mobile menu

### 7. Dropdown A11y
**File:** `/home/plateau/Desktop/Claude Code/noithatminhphuc/src/components/layout/Header.astro` (lines 41-67)
- CSS-only dropdown not keyboard accessible
- Missing `role="menu"` and `aria-haspopup`

---

## Low Priority

### 8. Unused Vite Warnings
```
Failed to resolve dependency: react-compiler-runtime, react-is, styled-components
```
- Sanity deps pre-bundling warnings - harmless but noisy

### 9. slugify Incomplete
**File:** `/home/plateau/Desktop/Claude Code/noithatminhphuc/src/lib/utils.ts` (line 32)
- Handles lowercase 'd' but 'D' case never reached after toLowerCase()

---

## Positive Observations

1. **Security headers configured** - X-Frame-Options, X-Content-Type-Options, X-XSS-Protection in vercel.json
2. **Reduced motion support** - Proper prefers-reduced-motion media query
3. **Focus states** - Good focus-visible styles for accessibility
4. **Vietnamese locale** - Correct vi-VN formatting for dates/currency
5. **Type safety** - TypeScript strict mode, proper interfaces
6. **Static generation** - Good performance choice for e-commerce
7. **Image caching** - 1-year immutable cache for images

---

## Recommended Actions

| Priority | Action |
|----------|--------|
| High | Add CSP header to vercel.json |
| High | Add width/height to hero image |
| Medium | Implement keyboard navigation for dropdowns |
| Medium | Add aria-expanded to mobile menu toggle |
| Low | Remove unused D handling in slugify |

---

## Metrics

| Metric | Status |
|--------|--------|
| TypeScript Check | 0 errors, 0 warnings |
| Build Ready | Yes (pending real Sanity ID) |
| Security Headers | 3/4 (missing CSP) |
| A11y | Good base, dropdown needs work |

---

## Unresolved Questions
1. When will real Sanity project ID be configured?
2. Newsletter form - Formspree or custom backend?
