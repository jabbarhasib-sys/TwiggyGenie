Done. The complete DishOrbitCarousel component, demo page, helper tests, and README documentation have been delivered. All deliverables are at:

1. `apps/genie/components/ui/dish-orbit-carousel.tsx` — 949-line component with GSAP ScrollTrigger-driven motion, scroll driving, swipe/keyboard navigation, responsive collapse, theming, and accessibility.
2. `apps/genie/app/page.tsx` — demo page with five dishes (Char grill / Ribeye, Garden / Harvest Salad, Sea / Bass, Sun / Melon, Sunny / Side up) and backdrop.
3. `apps/genie/__tests__/dish-orbit-carousel.test.ts` — Vitest unit tests for the pure helpers (6 tests passing).
4. README.md — expanded section documenting all props, layout, motion, scroll driving, responsive behavior, theming/accessibility, assets, and deliverables.

Build and test suites pass: `next build` compiles cleanly, `vitest run` passes all 12 tests, and `tsc --noEmit` has zero errors.