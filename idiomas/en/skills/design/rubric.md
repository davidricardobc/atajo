# Visual diagnosis rubric

Ten criteria, from 0 to 3 each, for a total out of 30. It works for any site; in a store, 8 and 10 weigh more. Each score carries its evidence (screenshot, file and line, or measured number). Without evidence there is no score.

Scale: 0 = broken or absent. 1 = exists, but messy. 2 = correct, with specific flaws. 3 = cared for and consistent.

| # | Criterion | What to look at | 0 | 1 | 2 | 3 |
|---|---|---|---|---|---|---|
| 1 | Typography | Whether it loads what the CSS declares; families, weights, scale, letter spacing | System font by accident, random sizes | Declared fonts that don't load, or more than 2 families; mixed-up weights | Fonts loaded; the scale has a jump somewhere | 1 or 2 families that load without a jump, 2 weights per family, short scale, spaced capitals only on labels |
| 2 | Space and rhythm | Side margins, air between sections, alignment at 360, 390 and 412 px | Horizontal scroll or cut-off content | Uneven margins, sections stuck together | Clear rhythm with one or two misalignments | A single spacing scale, symmetrical margins, air around the photos |
| 3 | Hierarchy | One idea per screen, how many color accents, banners | Everything competes; 3 or more calls to action per screen | Clear hierarchy, too many accents | One main call to action per screen, some noise | 2 or 3 tones plus neutrals, one accent, nothing superfluous |
| 4 | Photos | Ratio, background, light, frame, reserved space, resolution | Mixed ratios, pixelated photos or ones that jump on load | Fixed ratio, but uneven background and light, no frame | Consistent photos, the finish is missing | Same ratio, even background, a single frame, they appear without a jump, there's a scale photo and a packaging photo if applicable |
| 5 | Components | How many different radii, shadows, borders and button variants there are | Each screen looks like it's from another site | More than 5 radii or shadows; repeated components with variations | 3 to 5 values, with exceptions | Up to 3 radii and 3 shadows; one primary button, one secondary and one counter |
| 6 | Motion | How many durations and curves; which properties are animated; for what | Automatic carousel, parallax or main text that is slow to appear | More than 6 durations, animates `filter` or dimensions, the same curve to enter and exit | Short scale with exceptions; only `transform` and `opacity` | 4 durations and up to 5 curves in tokens; entering takes longer than exiting; nothing decorative infinite |
| 7 | States | Hover, press, focus, loading, confirmation, empty, error | Nothing responds to touch; focus isn't visible | There's hover but no `:active`; abrupt confirmations | Complete states, one of them abrupt | Everything responds in under 100 ms; the confirmation stays; hover only where there's a mouse |
| 8 | Measured performance | LCP, CLS and INP on a simulated phone (CPU 4x, slow network), median of 5 | LCP over 4 s or CLS over 0.25 | LCP over 2.5 and up to 4 s, or CLS over 0.1 and up to 0.25 | LCP of 2.5 s or less and CLS of 0.1 or less | LCP of 1.8 s or less, CLS of 0.02 or less, nothing heavy above the fold |
| 9 | Touch and motion accessibility | Reduced motion, touch target size, focus, contrast, hover that gets stuck | Ignores reduced motion; buttons under 24 px | Respects reduced motion by turning everything off; targets of 24 to 39 px | Targets of 40 px or more; visible focus; enough contrast (WCAG AA) | Reduced motion removes distance and keeps fades; 44 px targets; focus immediate and never covered |
| 10 | Trust and clarity | Costs and lead times before paying, cart or form confirmation, real proof | Costs that show up at the end; doubtful reviews | Costs visible late; no real proof | Costs and lead times visible; real reviews | Shipping and lead time from the product page, cart with photo, name, price and quantity, reviews with a count, real packaging in view |

## How to measure without opinions

- **Declared against loaded:** search for `@font-face`, the framework's font loader and the font links. Read in the browser the computed family of a heading and of a paragraph.
- **Counts with text search:** distinct duration values inside `transition` and `animation`, `cubic-bezier(`, `border-radius`, `box-shadow`, `font-size` and `letter-spacing`. Careful: `linear` also appears inside `linear-gradient`.
- **What is animated:** search for `filter`, `width`, `height`, `top`, `left`, `bottom` and `box-shadow` inside `transition` and `@keyframes`.
- **Touch:** real height of the smallest buttons at 390 px. Search for `:hover` outside `@media (hover: hover)` and for a missing `:active`.
- **Margins:** left and right edge of the main container at 360, 390 and 412 px. `scrollWidth` must equal `clientWidth`.
- **Performance:** `PerformanceObserver` with `largest-contentful-paint` and `layout-shift`, 5 runs per route. Note which element is the LCP: that one isn't animated.
- **Reduced motion:** with the preference on, scroll the whole page. `document.getAnimations()` must have nothing running and no text may be left with opacity below 1.

## How to read the total

- **0 to 12:** the basics first (criteria 2, 8 and 10). Polish doesn't cover for a slow or confusing site.
- **13 to 21:** there's a base. The jump is in typography, components and states (1, 5 and 7).
- **22 to 30:** details remain. Take care not to overload.

Rule: no criterion goes up at the expense of 8 or 10. If the polish costs speed or clarity, it doesn't go in.

## Diagnosis format

A table with criterion, score and evidence. Below it, three lines: what raises the level the most, what is protected and what needs the person's decision. When the work is done, the table is repeated with the new score next to it.

> Atajo · © 2026 David Bajonero · MIT
