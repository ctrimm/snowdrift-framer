# Decision Log — Snowdrift

Every data-backed decision, dated. Revisit an entry when new evidence
contradicts it; never let an unevidenced call harden into lore.

- **D1 — Accumulation is the product (Cory, 2026-11-29).** Cory's brief:
  "super realistic settings with accumulation, wind, etc. that the user can
  dial up or down." Falling flakes are commodity; piles that grow, cap page
  elements, and melt are the differentiator, so the simulation budget goes
  there first.
- **D2 — Free at launch, into the December window (2026-11-29).** It is
  Nov 29; a snow component's entire discovery season is the next five weeks.
  Free maximizes installs while the window is open (the Mochi/Waymark funnel
  pattern). A paid Pro — seasonal scheduling, more surfaces, interaction —
  is a candidate only if the free version proves installs; not scoped now.
- **D3 — Name "Snowdrift" is a working name (2026-11-29).** One word, names
  the accumulation directly. Formal Marketplace collision check is a
  submission gate. Fallbacks if taken: First Snow, Snowfall Studio, Snowkeep.
- **D4 — Canvas 2D, single canvas, no WebGL (2026-11-29).** Flake counts in
  the low thousands are well inside canvas 2D's budget, it composites
  cleanly over any page, and it keeps the component one dependency-light
  file. WebGL buys nothing at this particle count.
- **D5 — Element accumulation is opt-in via a CSS selector control
  (2026-11-29).** The component reads the tops of elements matching an
  owner-supplied selector (default: bottom of the area only) and grows
  ledges there. Framer's published pages carry `data-framer-name`
  attributes, so owners can target layers by name, e.g.
  `[data-framer-name="Nav"]`, `header`, `.card`. Selector matching is
  best-effort by nature: it re-scans on resize and on a slow interval, and
  the listing describes it as exactly that — no claim of magic.
- **D6 — Wind is a noise-driven system (2026-11-29).** Constant wind looks
  fake within seconds. Base strength + direction, with gustiness layering
  slow sine noise on top, is the cheapest model that reads as weather.
- **D7 — Melt is always running (2026-11-29).** Piles melt at the owner's
  rate (including zero = never). Without melt, accumulation is a one-way
  screenshot; with it, the scene breathes and long pages stay performant.
- **D8 — Performance is a feature, with numbers (2026-11-29).** DPR capped
  at 2, pause on hidden tab / off-screen, area-scaled flake counts, and a
  harness frame-budget gate (p95 < 20 ms at defaults). A snow component
  that janks the owner's page is a 1-star review and an uninstall.
- **D9 — Reduced motion defaults to a static scene (2026-11-29).** Under
  `prefers-reduced-motion`: piles drawn, no falling snow, unless the owner
  explicitly overrides. Vestibular safety beats seasonal cheer.
- **D10 — Build venue: Claude Code (cloud), repo-first (2026-11-29).**
  Same pattern as Turnaround: repo + local harness + `component/INSTALL.md`
  are the deliverables; Framer assembly follows INSTALL.md with or without
  Framer tools in the session. See AGENT_INSTRUCTIONS §2.
- **D11 — Flake budget: 1,800 at Intensity 100 on 1920×1080, hard cap 2,340
  (2026-11-29).** Spec started at 900. At 900, small Section frames (Blizzard
  preset, ~255×260) got ~30 flakes and read as empty. The harness frame gate at
  the doubled budget (Intensity 55 default → 990 flakes, 1920×1080, 10 ledges)
  measured p95 frame interval 16.7 ms and component work p95 2.1 ms
  (`harness/qa-results.json`, gate 11), far inside the 20 ms budget. Area factor
  clamps at 1.3× so 4K screens stop at 2,340.
- **D12 — Pile constants (2026-11-29).** 4 px columns; repose threshold 2.4 px
  per column (≈31°), relaxed until settled (≤ 8 passes/tick); deposit =
  radius × 2.2 spread ¼-weighted over five columns. A first pass used r² on
  three columns and let a single near flake spike a column by ~13 px, breaking
  the slope gate (worst slope 4.9 px). Each column's cap varies 0.88–1.0 × Max
  pile height on a smooth wave, so a full pile undulates as a drift instead of a
  flat slab (seen in the Blizzard capture). Ledges cap at max(4 px, ⅓ × Max
  pile). Only mid and near flakes land on ledges; far flakes fall "behind" the
  page, which reads as depth. Gate 4: mean ground height rises monotonically
  over 60 s and settles at 33.9 of 36 px with max 36.0.
- **D13 — Melt presets (2026-11-29).** Still 0 · Slow 1.5 · Thaw 12 · Fast thaw
  40 px/min. Thaw loses ≥ 50 % of a 32 px pile in two simulated minutes (gate
  5); Slow is low enough that snowfall at Intensity 55 still out-paces it.
- **D14 — "Start with snow" control added (2026-11-29).** The §4 Thaw preset has
  to start with a pile for visitors to watch it shrink, and owners asked for a
  scene that "arrives snowy" have no other way to get one. One extra control
  (0–100 % of Max pile height, default 0). The Calm reduced-motion scene uses
  max(45 %, this). Total controls: 19.
- **D15 — Overlay renders through a portal to `document.body` (2026-11-29).**
  Framer wraps code components in transformed containers; `position: fixed`
  inside a transformed ancestor is relative to that ancestor, not the viewport.
  The Overlay canvas is portalled to `body` so it really is fixed. In the
  editor canvas (`RenderTarget.canvas`) Overlay previews inside its own box
  instead, so it never covers the owner's canvas.
- **D16 — Section size comes from the layout box, not the screen box
  (2026-11-29).** In the Framer editor, Section previews drew piles over only
  part of the frame: `getBoundingClientRect` returns the zoomed size under the
  canvas's CSS transform. Section now measures `offsetWidth/offsetHeight` and
  divides ledge coordinates by the measured scale. The harness checks a Section
  under a 0.4× transform (qa-results `extra.editorZoom`). Framer's own
  screenshot of the demo page still showed partial piles in the four preset
  boxes after this fix. The cause is not established (the screenshot renderer
  is not the editor or a published page). Verify in Preview before
  submission; see SUBMISSION_CHECKLIST.
- **D17 — Sticky/fixed ledge targets are tracked live (2026-11-29).** Ledges are
  stored in document coordinates and drawn offset by scroll (gate 7: 0.000 px
  error after a 1000 px scroll). Elements inside a `position: fixed` ancestor
  keep viewport coordinates; `sticky` ones are re-measured each frame, so a
  sticky nav keeps its cap while the page scrolls under it.
- **D18 — Framer review follow-ups (2026-12-13).** Framer's automatic code
  review approved v1 and suggested three improvements, all adopted:
  (1) ledge targeting is scoped: new **Search inside** container control;
  empty means Section looks only in its own containing frame and Overlay
  looks page-wide (documented); a container that isn't found means no
  ledges, never the whole page; targeting is read-only (gate 6 checks the
  matched elements' markup is byte-identical before and after).
  (2) No `any`: typed `SnowEngine`, QA window additions
  (`SnowdriftQAWindow`, `SnowdriftQAOptions`, `SnowdriftQAHandle`,
  `SnowdriftQALib`), timers as `ReturnType<typeof setTimeout>`, and
  `hidden` callbacks typed with `SnowdriftProps`; `strict` typecheck clean.
  (3) Decorative/reduced-motion behaviour stated in the component doc, the
  Mode / Accumulate on / Reduced motion descriptions, and INSTALL.md.
- **D19 — Second Framer review round (2026-12-13).** A moderator made four
  recommendations. All four are adopted, and the rules are recorded in
  `docs/FRAMER_COMPONENT_RULES.md` §1, §3, §4 and §5.
  1. **Static rendering.** `useIsStaticRenderer()` gates the engine. On the
     editor canvas, in thumbnails and in exports, no rAF loop, interval,
     observer or ledge scan starts. A still SVG fallback (`StaticSnow`)
     previews the flakes and drift from props. `RenderTarget` stays only as
     an extra check that keeps an Overlay inside its box on the canvas. New
     gate 13 simulates the CANVAS, EXPORT and THUMBNAIL targets. It counts
     0 rAF, 0 intervals and 0 DOM queries from page load, and checks that
     the fallback renders.
  2. **No document-wide targeting.** `ledgeRoot` never returns or queries
     `document`.
     - With Search inside empty, it uses the frame Snowdrift sits in, in
       both modes. The Overlay's old page-wide default is gone.
     - A container selector resolves to the nearest ancestor
       (`host.closest`), or else a match inside that frame.
     - `safeQuery` no longer defaults its root to `document`.
     - Gate 6 spies on `Document.prototype.querySelector(All)` during a
       scan and expects 0 calls. It also checks that a Section can't reach
       a container outside its own frame.
  3. **Reduced motion always respected.** The Reduced motion control
     ("Owner's full effect") is removed. Visitors who prefer reduced motion
     always get the calm scene. Gate 8 now passes a leftover
     `reducedMotion: "full"` and still requires a still scene. Gate 12 now
     covers 19 controls.
  4. **Memoized settings.** The `JSON.stringify(toSettings(props))` effect
     key is replaced by `React.useMemo` on the ten props the simulation
     reads. The effect depends on that value.

  Migration: a saved instance that was set to "Owner's full effect" now gets
  the calm scene for visitors who prefer reduced motion. An Overlay that
  relied on page-wide ledges needs Snowdrift in the page's top frame, or a
  Search inside selector naming a parent frame. INSTALL §3 explains both.
