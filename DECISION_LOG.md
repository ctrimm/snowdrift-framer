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
