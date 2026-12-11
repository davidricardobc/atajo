---
name: design
description: Raises the visual level of a site or web app that already exists, the person's own or a client's, without losing sales or speed. Goes from the before screenshots to a diagnosis with a rubric, the brand gate, tokens, changes by layers (fonts, rhythm, photos, motion, states), measured verification (LCP, CLS, reduced motion), an independent visual review and a report with the before and the after. Doesn't change brand, colors or logo without the person's yes. Use when they say "make it look premium", "polish the design", "give the page a finish", "add micro-animations", "improve the typography", "the site looks amateur" or "design audit of this site". In Spanish, "que se vea premium", "púlele el diseño", "audita el diseño de este sitio".
---

# Design: raising the visual level of a site that already exists

Reply in the user's language.

It works for the person's site or a client's. The goal is for it to feel cared for without losing sales or speed.

Kit root: the folder with `kit.json`, looking upward. If it doesn't exist, this skill is installed as a plugin without the kit: say so and offer to install it (see README).

The orchestrator (your main session) coordinates. One agent does the diagnosis and the spec, another builds and a third, who didn't build, reviews the screenshots. Before launching each one, pass through `/orchestrate`. Support files, read when it's their turn:

- [rubric.md](rubric.md): 10 criteria from 0 to 3, how to measure them without opinions and how to read the total. Before the diagnosis.
- [principles.md](principles.md): what feels cared for, what isn't done and why. Before proposing changes.
- [motion.md](motion.md): motion tokens, browser support and CSS recipes. Before the spec and while building.

## When to use it and when not

- **Yes:** a site that works and should look better. A design audit of the person's own site or a possible client's. The final finish of an app made with `/app`.
- **No:** a site from scratch (`/app`). A brand change (new colors, logo or name): that's another conversation with the person or their client. A fix to a single component: do it directly.
- Run it through the priorities filter. If it's for a client, `/discovery` and `/proposal` come first.

## Hard rules

1. **Restraint.** What feels cared for comes from taking away: few tones, one headline font and one reading font, two weights, a short scale of timings. When in doubt between adding and removing, remove.
2. **Speed before ornament.** No change makes LCP worse or creates CLS. If an ornament costs speed, it doesn't go in.
3. **Forbidden:** carousels that advance on their own, parallax, hijacked scroll, heavy video on the phone's home screen, main text that appears slowly on scroll, notices that fade away for things the customer must verify.
4. **Everything with a fallback.** Without browser support, the content shows complete and still. Nothing hides behind an animation without `@supports`.
5. **Nothing enters animated above the fold on first load.** The LCP element doesn't start at opacity 0.
6. **Only `transform`, `opacity` and color are animated.** Shadow is animated with a pseudo-element. About 6 elements in motion at once at most.
7. **Reduced motion (`prefers-reduced-motion`):** distance is removed and fades are kept. Nothing decorative that moves on its own for more than 5 seconds.
8. **Touch first.** Hover goes inside `@media (hover: hover)`. Everything that gets touched responds with `:active` in under 100 ms.
9. **Brand, colors and logo aren't touched without the yes.** Watch out: a logo made of text changes by itself when the font it loads changes.
10. **What sells isn't broken.** Prices, cart, checkout, data, measurement, SEO and sales copy go in the "don't touch" contract.
11. **No animation library while CSS is enough.** It's evaluated only with 2 or more approved cases of gestures or layout animation.
12. **Real photos.** Never generated product images. The client's photos aren't altered: they're framed.

## Process

Each phase leaves a deliverable in the project's repo (for example `docs/<round>/`) and a line in the journal (`node scripts/diario.mjs "text"`).

### 0. Questions (with the person or their client)

At most 4, each with your recommendation:

- What stays fixed? Brand, colors, logo, texts.
- Which page sells the most and from which device do people buy?
- Is there a reference site they like?
- What can't be broken? Checkout, measurement, SEO.

### 1. Before screenshots (routine level, or the orchestrator)

- Phone (390 px at 2x) and desktop (1440 px), each page at the top and in full, plus the states: open cart, form, menu.
- With reduced motion on, so everything shows.
- A script that repeats the same way for the after (for example with Playwright): it only requests pages, doesn't submit forms, blocks third-party measurement.
- Baseline numbers: how many tests pass, LCP and CLS per route, on a simulated phone (CPU 4x, slow network, median of 5 runs). Note which element is the LCP.

### 2. Diagnosis with the rubric (hard level, the most capable model, read-only)

- Looks at up to 12 screenshots, the CSS and the key components.
- Fills in the rubric: score and concrete evidence per criterion (file and line, or measured number).
- Compares what's declared with what really loads. In a real case the CSS asked for two fonts and loaded neither.
- Counts the mess: different durations, curves, radii, shadows and font sizes.

### 3. Brand gate (the person decides)

If any change touches brand, colors, logo or texts, ask before going on. Each question carries a conservative default so the round isn't held up. Approving the direction is not approving a logo change.

### 4. Tokens and spec (the same agent as the diagnosis)

A `SPEC.md` of at most 200 lines:

- Tokens fitted into the variables that already exist: durations, curves, shadows, radii and type scale. Old values are remapped, not renamed all at once.
- Changes per page and component: file, what it does, priority (P0, P1, P2) and a measurable acceptance line.
- Contract of what isn't touched and a closed list of files that are.
- Inventory of `!important` on `transition` and `animation`: old rules can override the new tokens without the diff showing it.
- Verification with caps in numbers (how far LCP may move, CLS with no increase).
- Proposals that need a decision, apart and not built.

### 5. Apply by layers (hard level, high effort, one round)

In this order, because each layer holds up the next:

1. **Typography.** Fonts that really load (local, Latin subset, `font-display: swap`, one variable font better than several weight files, fallback adjusted with `size-adjust` so the text doesn't jump). Scale and weights.
2. **Space and rhythm.** Air between sections, even margins, unified radii and borders.
3. **Photos.** A single frame, fixed ratio, reserve background, joined to the card. CSS only.
4. **Motion.** First the tokens. Then drawers, cards and reveals below the fold.
5. **States.** Press, hover, focus, loading and confirmation.

If the repo has an `AGENTS.md` or a local framework guide (versions with big changes), the builder reads it before writing.

### 6. Verify (the orchestrator runs the cheap checks; the agent reports the rest)

- Tests, types, lint and build green, with the same number of tests as the baseline.
- After screenshots with the same script.
- Reduced motion: nothing running, nothing invisible.
- CLS with no increase and LCP within the spec's cap.
- A hand walkthrough of the purchase flow or the main form at 360, 390 and 412 px, without paying.
- **Independent visual review:** an agent that didn't build compares before and after against the rubric and delivers musts and improvements with the exact change.
- Screenshots don't show motion: record the walkthrough before and after with the same script and put them side by side.
- Always say what you verified and what the agent only reported. What wasn't tested on a real phone, say so.

### 7. Report and publishing

- Before and after side by side, per page, phone first. Open it with `node scripts/abrir.mjs <path>`.
- Rubric before and after, and the LCP and CLS numbers.
- What wasn't done and why. The pending decisions.
- The person tests on their phone. Publishing goes through `/publish`, with how to go back.
- After publishing, watch sales and conversion for a week or two. The visual side is a brand bet, not a proven lever.

## Images

- **Before asking for an image:** can it be solved with CSS (frame, veil, ratio, background)? Almost always yes.
- **They can be generated** (with `/codex` or another tool): abstract backgrounds and textures, supporting illustrations, icons, images for blog or social media, mockups to discuss an idea.
- **They are never generated:** product photos, packaging, people presented as customers, reviews, or anything someone could take for real.
- **Retouching real photos** (matching background, light, crop) is a different job: it's proposed and not done on one's own initiative.
- Generating images can cost: with the person's yes and with the spend noted.

## Model per piece

Levels from `idiomas/en/guias/orchestration.md`; caps and effort, from `/orchestrate`.

| Piece | Level | Effort |
|---|---|---|
| Screenshots, baseline, CSS map | routine, or the orchestrator | medium |
| Diagnosis and spec | hard, the most capable model | default |
| Building by layers | hard | high |
| Independent visual review | hard, the most capable model | default |
| Cheap verification and report | the orchestrator | |

## What a real case taught (an online store)

- Rubric before: 17 out of 30. Lowest: fonts that didn't load, motion without a system and touch states. Highest: speed and trust, which were protected with caps. First round: 21 out of 30, plus 5 musts from the independent review.
- Approximate spend: 350k tokens of medium level on two research pieces (already condensed into the support files), 480k of the most capable model on spec and review, 320k of hard level on building and fixes.
- Findings that repeat on other sites: declared fonts that nobody loads, an old fixed width that throws the phone off, reveals with `blur` and hover with no touch response.

Technical traps worth looking for from phase 1:

- **Measure the computed style, not just the CSS.** Old rules with `!important` overrode the new tokens without the diff showing it.
- **Tag selectors catch new markup.** Wrapping a text in `span` triggered a generic `span` rule and made a button unreadable.
- **`overflow-x: hidden` on `body` breaks `animation-timeline: view()`** because it turns it into a scroll container. Use `overflow-x: clip`.
- **A baseline with the home screen at opacity 0 lies.** The browser doesn't count the invisible as LCP. Look at which element is the LCP before setting caps.
- **Preloading the font isn't always worth it.** In one case it delayed first paint by almost a second with CPU 4x. Measure with and without preload. If the bundler doesn't generate the adjusted fallback, declare it by hand with a measured `size-adjust`.
- **Button crossfade:** the text going out disappears abruptly and the one coming in fades. If the two cross, it looks messy.
- **Windows:** a local production server running locks the build folder and the port. Stop it by its process number before building.

When closing each project, note in `conocimiento/` (with `/learn`) which recipe from [motion.md](motion.md) worked on a real device and which didn't.

## What needs a yes

- Any change to brand, colors, logo or sales texts (phase 3).
- Generating images that cost.
- Publishing, through `/publish`. Showing the before and after to a client with the person's name: draft first.

> Atajo · © 2026 David Bajonero · MIT
