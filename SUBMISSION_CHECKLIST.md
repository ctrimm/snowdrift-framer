# Submission Checklist — Snowdrift

✅ = done and verified. 🔲 = not done. Nothing gets ticked on someone's
say-so — the published preview is the evidence.

**Name & spec**

- 🔲 **Name-collision check (formal):** "Snowdrift" searched on the
  Marketplace as a component, template, vector set, and plugin name.
  Fallbacks if taken: First Snow, Snowfall Studio, Snowkeep (DECISION_LOG D3).
- ✅ **Tooling reality check recorded:** the Framer MCP was available. It
  created project "Snowdrift — Realistic Snow", created the code file by
  fetching `component/Snowdrift.tsx` from the pushed branch, and built both
  pages on the canvas. Evidence: project read-back, length and hash matched the
  repo file (47,013 chars). INSTALL.md documents the manual paste-in path too.

**Component (AGENT_INSTRUCTIONS §3, §5)**

- ✅ `component/Snowdrift.tsx` in repo = the shipped component,
  byte-for-byte (Framer read-back: same length and hash as commit 4ed219f).
  Imports only `react`, `react-dom` and `framer`; no `fetch`, XHR, beacons,
  storage or `eval` (source read). *Re-check if the file changes again.*
- ✅ Harness QA: all 12 gates in `harness/qa-results.json` pass (counts,
  depth behaviour, wind + gust response, accumulation growth/cap/repose,
  melt, ledges + invalid-selector fallback, overlay scroll geometry,
  reduced motion, hidden-tab pause, resize resampling, frame budget,
  every control wired).
- ✅ Piles read as snow on white, cream, dark, and photographic
  backgrounds: `harness/screenshots/readability-*.png`. On white/cream the
  *falling* flakes are white-on-white by nature. The Start Here page tells
  owners to pick a pale blue-grey Flake colour on light pages.
- ✅ Canvas is pointer-transparent everywhere; page text stays selectable
  and clickable under full Overlay snow (harness: a button under Intensity
  100 Overlay received its click, `elementFromPoint` returned the button,
  text selection worked — `qa-results.json` → `extra.pointerTransparency`).

**Demo & project**

- 🔲 Demo page: evening scene with Overlay snow accumulating on the nav
  and cards via the selector, plus the four Section presets (Dusting,
  Steady snow, Blizzard, Thaw). *Built in the Framer project (Home "/") and
  in the harness (`harness/src/demo.tsx`); editor screenshot shows caps on
  the nav, roof and cards. Left unticked: in Framer's screenshot the preset
  boxes drew piles across only part of each box (DECISION_LOG D16). Confirm
  all four presets fill their boxes in Preview.*
- 🔲 Start Here page: setup, Overlay vs Section, every control in one
  line, the selector how-to with examples, performance and reduced-motion
  notes, "More from Ignite Bright" cross-references with live URLs
  supplied by Cory; no guessed URLs. *Built at /start-here with all
  sections; the four cross-references carry "[Live URL to be supplied]"
  placeholders. Tick once Cory supplies the URLs.*
- ✅ Hygiene: no scratch pages (two pages: Demo "/" and Start Here
  "/start-here"); project titled "Snowdrift — Realistic Snow"; code file and
  styles filed under Assets → Components / Styles.

**Gallery & listing**

- 🔲 Gallery images in `marketplace/` are screenshots of the actual working
  component, badge-free (`00`–`05` + `demo.gif` per MARKETPLACE_LISTING).
  *`00`–`03`, `05` and `demo.gif` captured from the harness demo with
  `harness/gallery.mjs`. `04-controls` (the Framer properties panel) still
  needs capturing in Framer.*
- ✅ OG image + favicon set present in `marketplace/` (supplied with the
  seed repo) and set in the Framer project (site settings read-back: social
  image 1200×630, favicon 32×32, Apple touch icon 180×180).
- ✅ Listing copy within limits: name "Snowdrift" 9 chars (limit 20),
  byline "Realistic snow that piles up" 28 chars (limit 34), price Free.
  *(Counted: the byline is 28 characters, not 29.)*
- 🔲 Every listing claim re-checked against the shipped component on
  submission day — element accumulation wording especially (best-effort,
  never stronger).

**Cory's steps**

- 🔲 Publish the demo preview; watch it for two minutes — the nav should
  be wearing snow, and the page should never jank.
- 🔲 Creator → New Component submission (Free). December timing matters.
- 🔲 Optional: Community feed post announcing Snowdrift.
