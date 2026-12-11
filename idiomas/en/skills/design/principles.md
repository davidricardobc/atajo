# Principles: what feels cared for and what isn't done

Summary of two pieces of research on luxury brand sites, e-commerce usability studies and web performance guides. The principles stay here; if a figure has no source the person can check, it isn't used in an outward-facing text.

## 1. The central idea

What feels cared for comes from restraint: few tones, one well-loaded typeface, air and short, even movements. It doesn't come from adding effects.

Sites awarded for their effects tend to score better on design than on usability. A jury rewards the look; a customer rewards what's easy to use.

## 2. Patterns that work

| Pattern | What it looks like |
|---|---|
| Moderate headings | About 28 to 34 px on phone and 32 to 38 px on desktop. Less volume, more calm |
| A typeface with character for headings and a neutral one for reading | The heading one gives the voice; the reading one carries prices, data and paragraphs |
| Spaced capital labels | 12 to 14 px, with slight positive letter spacing. Only on labels, never in long text |
| Negative letter spacing only on large headings | Between -0.01 and -0.03 em |
| Few weights | Bold and italic only where there's a real hierarchy |
| One thing per screen | No banners or sale tone; short, confident text |
| Fixed photo ratio | All the photos in a list in the same ratio (3:4, 1:1 or 4:5). The grid doesn't jump |
| One timing per type of gesture | About 150 ms for states and about 300 ms for almost everything else, with the same curve repeated |
| Uniform background | The product as an object on an even background |
| Real packaging and delivery | Boxes, labels and parcels are also product photos |
| One photo with scale | A hand or a known object to understand the size |
| Thumbnails in view | Many people look at the photos before the text; if they're hidden, most don't see the others |
| Minimal palette | 2 or 3 tones plus neutrals. The lesson is the restriction, not a particular color |
| Texture of real objects | Glass, paper, fabric. No filters or effects on top |

## 3. Micro-interactions: how much and when

Almost everything fits between 100 and 400 ms. A simple response, close to 100 ms. A panel or a modal, 200 to 300 ms. Entering takes longer than exiting. What happens more often, shorter.

| Interaction | Do this | Avoid this |
|---|---|---|
| Card with a mouse | Second photo or a slight zoom, 300 to 400 ms | Depending on hover: on a phone it doesn't exist |
| Card on touch | Visual response in 100 to 150 ms | A tap that does nothing visible |
| Gallery | Visible thumbnails and a change of 200 to 300 ms | Only dots or arrows |
| Add to cart | The button responds in 100 ms and the confirmation stays; counter with subtotal; you can add another | A notice that fades away, a grayed-out locked button, offers tucked into the notice |
| Cart drawer | Enters in 250 to 300 ms slowing at the end, exits in 200 to 250 ms; photo, name, price and quantity | Covering everything with no clear way to close |
| Reveal on scroll | 400 ms or less, only once, only secondary content | Animating the main text: people pass by before it appears |
| Size or variant selector | 150 ms, and the price changes without reloading | Abrupt changes that look like an error |
| Loading skeletons | Only if loading lasts between 1 and 10 s | Flicker on loads under a second |
| Short notices | For minor things | For what the customer must verify |
| Fixed buy button at the bottom | Public tests give mixed results. Measure sales, not clicks | Taking it as good without measuring |
| Full-screen menu | Fast: it's opened many times | Slow openings of almost a second |

## 4. Speed rules

- In mobile commerce, a tenth of a second less load time shows up in conversion. Several case studies measured it; that's why ornament never pays with speed.
- Core Web Vitals goals, at the 75th percentile: LCP of 2.5 s or less, INP of 200 ms or less, CLS of 0.1 or less.
- Animate only `transform` and `opacity`.
- What makes people abandon a cart the most is costs that show up late. Shipping and lead time are stated from the product page.

## 5. What isn't done

| Don't do | Why |
|---|---|
| A carousel that advances on its own | It changes while the person is reading, especially on the phone, and looks like advertising. A still section performs the same or better |
| Automatic advance in general | Each message is seen for a fraction of the time |
| Parallax and hijacked scroll | They make people dizzy and clash with the reduced motion preference |
| Animating the main text on scroll | While it doesn't appear, the content doesn't exist for someone moving fast |
| Heavy background video on the phone | If it goes, with a cover image, `preload="none"` and a separate mobile version |
| Confirmations that fade away | The customer doubts and adds again |
| Hiding thumbnails | Most people don't see the other photos |
| Copying a famous brand without looking | Big brands also have automatic carousels and other mistakes |

## 6. Trust

- Real reviews, with a count and with the negative ones in view. The summary of how many there are per star weighs more than the loose reviews.
- Packaging and delivery in photos. Samples or small kits lower the risk of buying without trying.
- There's no evidence in favor of generic "secure site" seals.

## 7. An honest reading

Cases with conversion figures mix a change of platform, of checkout process and of speed. There is no clean case of "visual polish only". Polish is a brand bet: it's done without touching what sells and conversion is watched after publishing.

> Atajo · © 2026 David Bajonero · MIT
