# Motion without libraries: tokens, support and recipes

Recipes put together from official browser guides and public design systems. Not all of them have been tested on a real phone: when you close a project, note in `my-stuff/knowledge/` which one worked and which didn't.

## 1. Tokens

| Token | Value | What for |
|---|---|---|
| `--duration-micro` | 100 ms | Press, color, icon. Focus is not animated |
| `--duration-short` | 200 ms | Hover, fade, a button's state |
| `--duration-medium` | 320 ms | Drawer, a card that appears, accordion |
| `--duration-long` | 500 ms | Large photo, cover, view change |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Changes within the screen |
| `--ease-enter` | `cubic-bezier(0, 0, 0, 1)` | What comes in |
| `--ease-exit` | `cubic-bezier(0.3, 0, 1, 1)` | What goes out |
| `--ease-emphasized` | `cubic-bezier(0.05, 0.7, 0.1, 1)` | Photos and large pieces |
| `--ease-spring` | `linear(...)`, with a `cubic-bezier` as fallback | Slight bounce, for example on a counter |

Rules:

- Duration grows with the size of what moves.
- Exiting takes 50 to 100 ms less than entering.
- Stagger of 50 ms per element, up to 6 elements.

## 2. The token block

Without a framework, it goes inside `:root`. With Tailwind 4, inside `@theme static` after the `@import`, so the variables come out even if no utility uses them.

```css
:root {
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --ease-enter: cubic-bezier(0, 0, 0, 1);
  --ease-exit: cubic-bezier(0.3, 0, 1, 1);
  --ease-emphasized: cubic-bezier(0.05, 0.7, 0.1, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --duration-micro: 100ms;
  --duration-short: 200ms;
  --duration-medium: 320ms;
  --duration-long: 500ms;
  --stagger: 50ms;
  --reveal-y: 12px;
}
@supports (transition-timing-function: linear(0, 1)) {
  :root { --ease-spring: linear(0, 0.266, 0.684, 0.965, 1.074, 1.077, 1.043, 1.013, 0.997, 0.993, 0.995, 0.998, 1); }
}
@media (prefers-reduced-motion: reduce) {
  :root { --reveal-y: 0px; }
}
```

- In Tailwind 4, the `--ease-*` variables create `ease-*` utilities. Durations are used with `duration-(--duration-short)`. Its `hover:` variant already sits inside `@media (hover: hover)`.
- If the site already has named curves, they are remapped (`--ease-vieja: var(--ease-standard)`). Not everything gets renamed at once.

## 3. Support and fallback

Versions from which it works, as of late 2026. Confirm them in an up-to-date support table before depending on a technique.

| Technique | Chrome and Android | Safari and iOS | If there's no support |
|---|---|---|---|
| `transform` and `opacity` transition | all | all | doesn't apply |
| `@starting-style` | 117 | 17.5 | appears without animating |
| `transition-behavior: allow-discrete` | 117 | 17.4 | instant change |
| `animation-timeline: view()` | 115 | 26 | still and visible, inside `@supports` |
| View Transitions on the same page | 111 | 18 | navigates without animating |
| `linear()` | 113 | 17.2 | a `cubic-bezier` is declared before it |
| `interpolate-size` and `::details-content` | 129 and 131 | partial | opens without animating |

Traps:

- `@starting-style` goes after the rules of the final state.
- `allow-discrete` goes in `transition-behavior`, separately, not inside the `transition` shorthand.
- `animation-timeline` is written after the `animation` shorthand, or the shorthand erases it.
- If there's already a reveal with IntersectionObserver, have it skip whatever `view()` animates.

## 4. Accessibility and performance

- **Reduced motion:** remove the distance and keep the opacity and color fades. Avoid `* { transition: none !important }`: it turns off more than the preference asks for and overrides the tokens.
- **WCAG 2.2.2:** nothing that moves on its own for more than 5 seconds without a way to pause it. A shine is a single pass.
- **Focus:** immediate. The `outline` is neither animated nor removed.
- **Properties:** only `transform` and `opacity`. `box-shadow`, `filter`, `clip-path` and dimensions force a repaint or a recalculation.
- **`will-change`:** only right before the motion, and removed afterwards.
- **Above the fold:** nothing starts at opacity 0; it delays the LCP.
- **Fonts:** one variable font with a Latin subset, `font-display: swap` and a fallback with `size-adjust` so the text doesn't jump.
- **Images:** `sizes` on the grids, preload only for the LCP image and a background color on the container. The option's name changes between framework versions: check its local guide.
- **Measuring:** simulated phone with CPU 4x and slow network, median of 5 runs, and close with a real phone.

## 5. Recipes

**Card with photo zoom and a pseudo-element shadow**

```css
.card { position: relative; isolation: isolate; }
.card::after {
  content: ""; position: absolute; inset: 0; z-index: -1;
  border-radius: inherit; pointer-events: none;
  box-shadow: 0 14px 34px rgb(0 0 0 / .4);
  opacity: 0; transition: opacity var(--duration-short) var(--ease-standard);
}
.card-media { overflow: hidden; }
.card-media img { transition: transform var(--duration-long) var(--ease-emphasized); }
@media (hover: hover) {
  .card:hover .card-media img { transform: scale(1.04); }
  .card:hover::after { opacity: 1; }
}
.card:active .card-media img { transform: scale(1.02); }
```

**Button with a confirmation that doesn't change size.** Both texts occupy the same grid cell; one fades out and the other rises.

```html
<button class="btn-add" data-state="idle">
  <span class="idle">Agregar</span>
  <span class="ok" aria-hidden="true">Agregado</span>
</button>
```

```css
.btn-add { display: grid; transition: transform var(--duration-micro) var(--ease-standard); }
.btn-add > span {
  grid-area: 1 / 1;
  transition: opacity var(--duration-short) var(--ease-standard),
              transform var(--duration-short) var(--ease-standard);
}
.btn-add .ok { opacity: 0; transform: translateY(var(--reveal-y)); }
.btn-add[data-state="done"] .idle { opacity: 0; transition-duration: 0s; }
.btn-add[data-state="done"] .ok { opacity: 1; transform: none; }
.btn-add:active { transform: scale(.97); }
```

The text going out switches off abruptly (`transition-duration: 0s`) and only the one coming in fades: if the two cross, it looks messy.

**Counter that bounces.** Changing the element's key on each change (or removing and adding the class) restarts the animation.

```css
@keyframes pop { from { transform: scale(.7); } to { transform: scale(1); } }
.badge-pop { animation: pop 450ms var(--ease-spring) both; }
@media (prefers-reduced-motion: reduce) { .badge-pop { animation: none; } }
```

**Reveal below the fold, without JavaScript.** Without support, it stays still and visible.

```css
@keyframes rise { from { opacity: 0; transform: translateY(var(--reveal-y)); } }
@supports (animation-timeline: view()) {
  @media (prefers-reduced-motion: no-preference) {
    .reveal {
      animation: rise linear both;
      animation-timeline: view();
      animation-range: entry 0% cover 20%;
    }
  }
}
```

Stagger after a user action: `animation: rise var(--duration-medium) var(--ease-enter) both; animation-delay: calc(var(--i, 0) * var(--stagger));` with `--i` equal to the element's position, from 0 to 5.

**Drawer (cart or menu)**

```css
.drawer {
  visibility: hidden; transform: translateX(100%);
  transition: transform var(--duration-short) var(--ease-exit),
              visibility 0s linear var(--duration-short);
}
.drawer.is-open {
  visibility: visible; transform: none;
  transition: transform var(--duration-medium) var(--ease-enter), visibility 0s;
}
@media (prefers-reduced-motion: reduce) {
  .drawer { transform: none; opacity: 0;
    transition: opacity var(--duration-short), visibility 0s linear var(--duration-short); }
  .drawer.is-open { opacity: 1; }
}
```

**Accordion with `<details>`**

```css
details::details-content { interpolate-size: allow-keywords; overflow: clip; }
details:not([open])::details-content { block-size: 0; }
@media (prefers-reduced-motion: no-preference) {
  details::details-content {
    transition: block-size var(--duration-medium) var(--ease-standard),
                content-visibility var(--duration-medium);
    transition-behavior: allow-discrete;
  }
}
```

**Photo from the card to the product page** (optional, with View Transitions). The same transition name at the origin and at the destination, unique on each page. If the framework complicates it or breaks the types, drop it: it's ornament.

**Shine on the main button:** a single pass on mouse hover, with `transform` on an `::after`. **Loading skeleton:** shine with `transform`, only while loading, and still with reduced motion.

## 6. When a library does make sense

An animation library for React weighs from a few to several dozen kB, depending on how it's loaded. It's evaluated only with 2 or more approved cases of: dragging with inertia, layout animation (gaps that close when an element is removed) or gestures with physics. It's loaded only on the route that uses it and the weight and the LCP are measured before and after.

> Atajo · © 2026 David Bajonero · MIT
