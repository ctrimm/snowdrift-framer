# Submission Checklist — Snowdrift

✅ = done and verified. 🔲 = not done. Nothing gets ticked on someone's
say-so — the published preview is the evidence.

**Name & spec**

- 🔲 **Name-collision check (formal):** "Snowdrift" searched on the
  Marketplace as a component, template, vector set, and plugin name.
  Fallbacks if taken: First Snow, Snowfall Studio, Snowkeep (DECISION_LOG D3).
- 🔲 **Tooling reality check recorded:** whether the Framer MCP could
  create/edit the code component, or the repo `.tsx` +
  `component/INSTALL.md` paste-in path was used (AGENT_INSTRUCTIONS §2).

**Component (AGENT_INSTRUCTIONS §3, §5)**

- 🔲 `component/Snowdrift.tsx` in repo = the shipped component,
  byte-for-byte; dependency only `framer`; no network calls, no tracking.
- 🔲 Harness QA: all 12 gates in `harness/qa-results.json` pass (counts,
  depth behaviour, wind + gust response, accumulation growth/cap/repose,
  melt, ledges + invalid-selector fallback, overlay scroll geometry,
  reduced motion, hidden-tab pause, resize resampling, frame budget,
  every control wired).
- 🔲 Piles read as snow on white, cream, dark, and photographic
  backgrounds (screenshot evidence in the harness).
- 🔲 Canvas is pointer-transparent everywhere; page text stays selectable
  and clickable under full Overlay snow.

**Demo & project**

- 🔲 Demo page: evening scene with Overlay snow accumulating on the nav
  and cards via the selector, plus the four Section presets (Dusting,
  Steady snow, Blizzard, Thaw).
- 🔲 Start Here page: setup, Overlay vs Section, every control in one
  line, the selector how-to with examples, performance and reduced-motion
  notes, "More from Ignite Bright" cross-references with live URLs
  supplied by Cory; no guessed URLs.
- 🔲 Hygiene: no scratch pages; project titled "Snowdrift — Realistic Snow".

**Gallery & listing**

- 🔲 Gallery images in `marketplace/` are screenshots of the actual working
  component, badge-free (`00`–`05` + `demo.gif` per MARKETPLACE_LISTING).
- 🔲 OG image + favicon set present in `marketplace/` (supplied with the
  seed repo) and set in the Framer project.
- 🔲 Listing copy within limits: name "Snowdrift" 9 chars (limit 20),
  byline "Realistic snow that piles up" 29 chars (limit 34), price Free.
- 🔲 Every listing claim re-checked against the shipped component on
  submission day — element accumulation wording especially (best-effort,
  never stronger).

**Cory's steps**

- 🔲 Publish the demo preview; watch it for two minutes — the nav should
  be wearing snow, and the page should never jank.
- 🔲 Creator → New Component submission (Free). December timing matters.
- 🔲 Optional: Community feed post announcing Snowdrift.
