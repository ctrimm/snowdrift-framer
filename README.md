# Snowdrift — realistic snow that piles up

A Framer code component that adds physically-behaved snowfall to a site:
depth-layered flakes, wind with real gusts, and snow that **accumulates** —
on the ground and, optionally, on the owner's own page elements — then melts.

## Why this exists

Every snow widget on the web is the same floating confetti loop: flakes fall,
flakes vanish, nothing ever lands. Snowdrift is the one where the snow stays.
Accumulation changes it from a decoration into a scene — a nav bar slowly
capping with snow sells winter in a way falling flakes alone never do. The
settings are the product: intensity, wind, gustiness, pile height, and melt
are all dials the owner turns, from first dusting to blizzard to spring thaw.

Free on the Framer Marketplace, launched into the December window — a
seasonal funnel product for the Ignite Bright catalog.

## The product

- One code component, `component/Snowdrift.tsx`, rendering to a single
  canvas. No assets, no network, `pointer-events: none` always.
- Three depth layers (far / mid / near) with size, speed, blur, and wind
  response scaled by depth.
- Wind as a system, not a constant: base strength and direction plus a
  gustiness control that varies it over time.
- Accumulation as a heightfield: piles grow where flakes land, smooth toward
  an angle of repose, sparkle faintly, and melt at an owner-set rate.
  Optional ledge accumulation on owner-chosen elements via a CSS selector.
- Performance discipline: DPR capped, simulation pauses when the tab is
  hidden or the component is off-screen, flake count auto-scales to the area.
- `prefers-reduced-motion` gets a calm, static scene by default.

## Repo map

- `AGENT_INSTRUCTIONS.md` — the build spec. Start here.
- `component/` — the component and its `INSTALL.md` (written during the build).
- `harness/` — local verification harness (built during the build, not shipped).
- `MARKETPLACE_LISTING.md` — paste-ready listing copy.
- `SUBMISSION_CHECKLIST.md` — what "done" means, gate by gate.
- `DECISION_LOG.md` — every data-backed decision, dated.
- `marketplace/` — OG image, favicons, gallery media.

## Status

Built 2026-11-29. Component, INSTALL.md and harness are in the repo. All 12 QA
gates pass (`harness/qa-results.json`). The Framer project "Snowdrift —
Realistic Snow" has the code file, the Demo page and the Start Here page.
Remaining before submission: SUBMISSION_CHECKLIST.md.

Run the harness:

```sh
cd harness
npm install
npm run qa          # all gates → qa-results.json + screenshots/
node gallery.mjs    # regenerate marketplace/ captures
npm run serve       # http://localhost:8787/demo.html
```
