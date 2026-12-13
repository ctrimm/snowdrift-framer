# Installing Snowdrift in Framer

`Snowdrift.tsx` is the whole product: one file, imports only `react`,
`react-dom` and `framer`. No assets, no network calls.

## 1. Add the code file

1. In your Framer project, open **Assets → Code** and click **+ → New code file**.
2. Name it `Snowdrift` (Framer adds `.tsx`).
3. Replace everything in the file with the contents of
   [`component/Snowdrift.tsx`](./Snowdrift.tsx), byte for byte, and save.
4. The **Snowdrift** component now appears under Assets → Code. It has one
   default export and no other exports.

## 2. Put it on a page

### Overlay (snow over the whole page)

1. Drag **Snowdrift** onto the page, anywhere. Size it to something small, such as
   200 × 120; the size doesn't matter in Overlay mode.
2. Leave **Mode = Overlay**. On the published site (and in Preview) the snow
   covers the viewport on a fixed, pointer-transparent canvas (`z-index` 999 by
   default). In the editor canvas it previews inside its own box, so it never
   covers your work.
3. For site-wide snow, put one Overlay instance in your layout template (or on
   each page). Do not stack two Overlays on one page.

### Section (a snow globe inside a frame)

1. Place Snowdrift inside the frame you want to snow in (a hero, a banner,
   a card).
2. Set **Position = Absolute** with all four pins at 0, so it fills the
   frame. Set **Mode = Section**.
3. Give the parent frame **Clip content** so piles stay inside its corners.
4. Layers inside the same frame can catch snow with **Accumulate on** (below).

## 3. Snow on your own elements ("Accumulate on")

Published Framer pages put each layer's name on its element as
`data-framer-name`. Type a CSS selector into **Accumulate on** and every
matching element's top edge becomes a ledge that collects snow.

| You want snow on…            | Type this                                             |
| ---------------------------- | ----------------------------------------------------- |
| a layer named “Nav”          | `[data-framer-name="Nav"]`                            |
| layers named “Nav” and “Card”| `[data-framer-name="Nav"], [data-framer-name="Card"]` |
| every `<header>`             | `header`                                              |
| elements with class `card`   | `.card`                                               |

**Finding a layer's name:** it's the name shown in the Layers panel. Rename the
layer to something simple (e.g. `Nav`) and use that exact name; capitals
count. Layers inside a component instance carry the names used inside the
component.

**Where it looks ("Search inside"):** Snowdrift never searches the whole
document. It starts from where you placed it:

- **Empty (default):** only inside the frame Snowdrift sits in. For an
  Overlay, put Snowdrift in your page's top frame (next to the nav and
  sections) and that frame is what it searches.
- **A container selector**, e.g. `[data-framer-name="Hero"]`: the nearest
  frame *around* Snowdrift with that name (use this to widen the search to a
  parent frame), or else a frame with that name *inside* Snowdrift's own frame
  (use this to narrow it to one area).
- If the container isn't found, no ledges are used. It never falls back to
  the whole page.

**Read-only:** Snowdrift only *measures* the elements it matches (their box
and whether they're sticky/fixed). It never changes them: no styles, classes,
attributes or event listeners are added.

**How it behaves (best-effort by design):**

- Re-scans on resize, when scrolling settles, and every 2 seconds, so layers
  that move or lazy-load are picked up.
- Uses at most 40 elements; skips elements narrower than 24 px and elements
  far off-screen. Snow on an element is remembered while it is scrolled away.
- Sticky and fixed layers (a sticky nav, for example) are tracked as they move.
- A selector that matches nothing, or isn't valid CSS, means ground-only
  snow. It never throws.
- Ledges hold about a third of **Max pile height** (4 px minimum). Only mid
  and near flakes land on ledges; far flakes fall "behind" the page.

## 4. Controls

| Control          | What it does |
| ---------------- | ------------ |
| Mode             | Overlay (whole viewport, fixed) or Section (fills its own frame). |
| Intensity        | 0–100. At 100, 1,800 flakes on a 1920×1080 area; scales with area, hard cap 2,340. |
| Flake size       | 0.5–2× flake radius. |
| Fall speed       | 0.5–2× fall speed. |
| Sway             | 0–100 side-to-side drift. |
| Wind             | −100 (left) to +100 (right); ±100 = 120 px/s. |
| Gustiness        | 0–100; layered gusts on periods of ~5–19 s, up to ±140 px/s. |
| Accumulation     | On/off. Off = falling snow only. |
| Accumulate on    | CSS selector for ledges (see above). Empty = ground only. Read-only. |
| Search inside    | Where ledges are looked for, starting from Snowdrift itself. Empty = the frame it sits in. A selector = the nearest parent frame that matches, or a matching frame inside its own frame. Never the whole document. |
| Max pile height  | Ground pile cap in px (ledges ≈ ⅓ of this). |
| Melt rate        | Still 0 · Slow 1.5 · Thaw 12 · Fast thaw 40 px/min. |
| Start with snow  | 0–100 % of Max pile height already on the ground at page load. |
| Sparkle          | Brief glints on the piles. Off under Calm reduced motion. |
| Flake colour     | Falling flakes. On white or cream pages, a pale blue-grey shows best. |
| Pile colour      | Settled snow. |
| Shadow tint      | Base shading and contour that make piles read on light pages. |
| Opacity          | 0–100 % for the whole effect. |
| Z-index          | Overlay only. Default 999: above normal page content; raise or lower to sit under your own modals or sticky UI. |

## Accessibility: decorative only

Snowdrift is purely decorative and carries no content. Its canvas is
`aria-hidden`, has `pointer-events: none` (every click, hover and text
selection reaches the page underneath), and never takes focus. Screen readers
skip it entirely. Nothing on the page depends on it, so removing it never
changes what a visitor can read or do.

Reduced motion is always respected and follows the visitor's
`prefers-reduced-motion` setting live. A visitor who asks for less motion sees
still snow already settled on the ground and ledges, with no falling flakes,
no sparkle and no animation loop. There is no setting that overrides this.

## In the Framer editor, exports and thumbnails

Wherever Framer renders statically (the editor canvas, thumbnails, exports),
Snowdrift draws a still picture instead: a scatter of flakes and, with
Accumulation on, a drift along the bottom, using your colours, Intensity,
Flake size, Max pile height and Start with snow. No animation loop, timers or
ledge scanning run there. Use Preview or the published site to see the live
effect.

## 5. Performance notes

- One canvas and one `requestAnimationFrame` loop per instance; the simulation
  uses delta time, so it runs the same at 60 or 120 Hz.
- Device pixel ratio capped at 2.
- Pauses whenever the tab is hidden (no catch-up jump on return). Section
  instances also pause when scrolled off-screen; Overlay pauses only when hidden.
- Harness frame gate: p95 frame interval 16.7 ms, component work p95 about 2 ms at
  default settings, 1920×1080, three fixture sections. See
  `harness/qa-results.json`.

## 6. Recommended demo settings

These are the four Section presets on the demo page:

| Preset      | Settings |
| ----------- | -------- |
| Dusting     | Intensity 22, Flake size 0.8, Fall speed 0.8, Wind 6, Gustiness 15, Max pile 12, Melt Slow |
| Steady snow | Intensity 55, Wind 15, Gustiness 35, Max pile 36, Melt Slow |
| Blizzard    | Intensity 100, Flake size 1.1, Fall speed 1.7, Sway 30, Wind 85, Gustiness 80, Max pile 70, Melt Still |
| Thaw        | Intensity 10, Max pile 50, Melt Thaw, Start with snow 90 % |

Overlay on the demo: Intensity 55, Max pile 34,
Accumulate on `[data-framer-name="Nav"], [data-framer-name="Card"]`.
