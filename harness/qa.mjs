// Snowdrift QA — runs the 12 gates of AGENT_INSTRUCTIONS §5 in headless Chromium
// and writes harness/qa-results.json plus screenshots in harness/screenshots/.
//
//   cd harness && npm install && npm run qa
//
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import path from "node:path"
import fs from "node:fs"
import { serve } from "./serve.mjs"

const require = createRequire(import.meta.url)
const { chromium } = require("playwright")
const here = path.dirname(fileURLToPath(import.meta.url))
const shots = path.join(here, "screenshots")
fs.mkdirSync(shots, { recursive: true })

const { srv, url } = await serve(path.join(here, "dist"))
const browser = await chromium.launch()
const results = []
const started = new Date().toISOString()

function record(gate, name, pass, evidence) {
    results.push({ gate, name, pass: !!pass, evidence })
    console.log(`${pass ? "PASS" : "FAIL"}  ${gate}. ${name}`)
    if (!pass) console.log("      ", JSON.stringify(evidence))
}

async function open(query, { viewport = { width: 1280, height: 800 }, reduced = false, init = null, wait = true } = {}) {
    const ctx = await browser.newContext({ viewport, reducedMotion: reduced ? "reduce" : "no-preference" })
    if (init) await ctx.addInitScript(init)
    const page = await ctx.newPage()
    const errors = []
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
    page.on("pageerror", (e) => errors.push(String(e)))
    await page.goto(`${url}/${query}`)
    if (wait) await page.waitForFunction(() => (window.__snowdrift || []).length > 0, null, { timeout: 10000 }).catch(() => {})
    return { ctx, page, errors }
}
const q = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(typeof v === "string" ? v : JSON.stringify(v))}`).join("&")

// ── Gate 1: counts scale with intensity & area; zero console errors in all modes ──
{
    const { ctx, page, errors } = await open(`fixture.html?${q({ qa: "1", manual: "1" })}`)
    const counts = await page.evaluate(() => {
        const { SnowSim } = window.__snowdriftLib
        const base = { flakeSize: 1, fallSpeed: 1, sway: 50, wind: 0, gustiness: 0, accumulation: true, maxPile: 36, meltRate: 1.5, sparkle: true }
        const out = {}
        for (const [w, h] of [[1920, 1080], [960, 540], [3840, 2160]]) {
            out[`${w}x${h}`] = [0, 25, 55, 100].map((intensity) => new SnowSim(w, h, { ...base, intensity }, 1).n)
        }
        out.hardCap = window.__snowdriftLib.HARD_CAP
        out.atFullHd = Math.round(out.hardCap / 1.3)
        return out
    })
    await ctx.close()
    const fhd = counts["1920x1080"]
    const half = counts["960x540"]
    const monotonic = (a) => a.every((v, i) => i === 0 || v > a[i - 1])
    const areaOk = Math.abs(half[3] / fhd[3] - 0.25) < 0.02
    const capOk = counts["3840x2160"][3] <= counts.hardCap && fhd[3] === counts.atFullHd
    // console errors across every mode and the reduced-motion scene
    const modes = [
        `fixture.html?${q({ qa: "1", mode: "overlay", selector: '[data-framer-name="Nav"], .card' })}`,
        `fixture.html?${q({ qa: "1", mode: "section", selector: ".card" })}`,
        `fixture.html?${q({ qa: "1", mode: "overlay", selector: "" })}`,
        `fixture.html?${q({ qa: "1", mode: "overlay", selector: "[[[not valid" })}`,
        `fixture.html?${q({ qa: "1", mode: "overlay", selector: ".does-not-exist" })}`,
        `demo.html?qa=1`,
    ]
    const errorLog = {}
    for (const m of modes) {
        for (const reduced of [false, true]) {
            const o = await open(m, { reduced })
            await o.page.waitForTimeout(1500)
            errorLog[`${m}${reduced ? " [reduced]" : ""}`] = o.errors
            await o.ctx.close()
        }
    }
    const totalErrors = Object.values(errorLog).flat().length
    record(1, "Flake count scales with Intensity and area; zero console errors in all modes", monotonic(fhd) && monotonic(half) && areaOk && capOk && totalErrors === 0, {
        countsByAreaAtIntensity_0_25_55_100: counts,
        quarterAreaRatioAt100: +(half[3] / fhd[3]).toFixed(3),
        hardCap: counts.hardCap,
        pagesChecked: Object.keys(errorLog).length,
        consoleErrors: totalErrors,
    })
}

// ── Gates 2–5, 10 run on the pure simulation via the QA hook ──
const sim = await open(`fixture.html?${q({ qa: "1", manual: "1" })}`)

// Gate 2: depth behaviour
{
    const r = await sim.page.evaluate(() => {
        const { SnowSim } = window.__snowdriftLib
        const s = new SnowSim(1920, 1080, { intensity: 100, flakeSize: 1, fallSpeed: 1, sway: 0, wind: 80, gustiness: 0, accumulation: false, maxPile: 36, meltRate: 0, sparkle: false }, 7)
        const per = [0, 1, 2].map(() => ({ n: 0, r: 0, v: 0 }))
        for (let i = 0; i < s.n; i++) {
            const p = per[s.layer[i]]
            p.n++
            p.r += s.r[i]
            p.v += s.v[i]
        }
        s.driftByLayer = [0, 0, 0]
        for (let k = 0; k < 300; k++) s.step(1 / 60)
        return per.map((p, li) => ({ layer: ["far", "mid", "near"][li], count: p.n, meanRadius: +(p.r / p.n).toFixed(2), meanFallSpeed: +(p.v / p.n).toFixed(1), windDriftPxPerFlakePerSec: +(s.driftByLayer[li] / p.n / 5).toFixed(1) }))
    })
    const [far, mid, near] = r
    const pass = near.meanRadius > mid.meanRadius && mid.meanRadius > far.meanRadius && near.meanFallSpeed > mid.meanFallSpeed && mid.meanFallSpeed > far.meanFallSpeed && near.windDriftPxPerFlakePerSec > mid.windDriftPxPerFlakePerSec && mid.windDriftPxPerFlakePerSec > far.windDriftPxPerFlakePerSec
    record(2, "Depth: near flakes larger, faster, more wind-responsive than far", pass, { layers: r, mixShare: r.map((l) => +(l.count / r.reduce((a, b) => a + b.count, 0)).toFixed(2)) })
}

// Gate 3: wind drift and gust variance
{
    const r = await sim.page.evaluate(() => {
        const { SnowSim } = window.__snowdriftLib
        const cfg = (wind, gustiness) => ({ intensity: 60, flakeSize: 1, fallSpeed: 1, sway: 50, wind, gustiness, accumulation: false, maxPile: 36, meltRate: 0, sparkle: false })
        const drift = (wind) => {
            const s = new SnowSim(1920, 1080, cfg(wind, 0), 11)
            const n = s.n
            s.driftByLayer = [0, 0, 0]
            for (let k = 0; k < 600; k++) s.step(1 / 60)
            const total = s.driftByLayer.reduce((a, b) => a + b, 0)
            return total / n / 10 // px per flake per second
        }
        // Mean |net drift| per flake at wind 0 (sway only) over the same window, for a fair
        // 3× comparison. Per-flake displacement is integrated step by step so respawns
        // and horizontal wraps do not count as drift.
        const s0 = new SnowSim(1920, 1080, cfg(0, 0), 11)
        const acc = new Float64Array(s0.n)
        for (let k = 0; k < 600; k++) {
            const px = Array.from(s0.x)
            const py = Array.from(s0.y)
            s0.step(1 / 60)
            for (let i = 0; i < s0.n; i++) {
                const dx = s0.x[i] - px[i]
                if (s0.y[i] < py[i] || Math.abs(dx) > 200) continue // respawned or wrapped
                acc[i] += dx
            }
        }
        let abs0 = 0
        for (let i = 0; i < s0.n; i++) abs0 += Math.abs(acc[i])
        abs0 = abs0 / s0.n / 10
        const sample = (g) => {
            const s = new SnowSim(800, 600, cfg(0, g), 3)
            const vals = []
            for (let t = 0; t <= 30; t += 0.1) vals.push(s.wind(t))
            const mean = vals.reduce((a, b) => a + b, 0) / vals.length
            const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length)
            return { sd, min: Math.min(...vals), max: Math.max(...vals) }
        }
        return { drift80: drift(80), drift0Signed: drift(0), drift0Abs: abs0, gust80: sample(80), gust0: sample(0) }
    })
    const pass = r.drift80 > 0 && r.drift80 >= 3 * r.drift0Abs && r.gust80.sd > 20 && r.gust0.sd < 1e-6
    record(3, "Wind +80 drifts right ≥3× Wind 0; Gustiness 80 varies wind over 30 s", pass, {
        meanDriftWind80PxPerSec: +r.drift80.toFixed(1),
        meanSignedDriftWind0PxPerSec: +r.drift0Signed.toFixed(2),
        meanAbsDriftWind0PxPerSec: +r.drift0Abs.toFixed(2),
        ratio: +(r.drift80 / r.drift0Abs).toFixed(1),
        gust80: { stdevPxPerSec: +r.gust80.sd.toFixed(1), min: +r.gust80.min.toFixed(1), max: +r.gust80.max.toFixed(1) },
        gust0StdevPxPerSec: r.gust0.sd,
    })
}

// Gate 4: accumulation growth, cap, repose
{
    const r = await sim.page.evaluate(() => {
        const { SnowSim, REPOSE } = window.__snowdriftLib
        const maxPile = 36
        const s = new SnowSim(1280, 800, { intensity: 60, flakeSize: 1, fallSpeed: 1, sway: 50, wind: 10, gustiness: 35, accumulation: true, maxPile, meltRate: 1.5, sparkle: true }, 5)
        const means = []
        let worstSlope = 0
        for (let sec = 1; sec <= 60; sec++) {
            for (let k = 0; k < 60; k++) s.step(1 / 60)
            means.push(s.ground.mean())
            worstSlope = Math.max(worstSlope, s.ground.maxSlope())
        }
        let monotonic = true
        for (let i = 1; i < means.length; i++) if (means[i] < means[i - 1]) monotonic = false
        // Long run (no melt) to reach the cap
        const c = new SnowSim(1280, 800, { intensity: 60, flakeSize: 1, fallSpeed: 1, sway: 50, wind: 10, gustiness: 35, accumulation: true, maxPile, meltRate: 0, sparkle: false }, 5)
        let secs = 0
        while (secs < 3600 && c.ground.mean() < maxPile * 0.9) {
            for (let k = 0; k < 30; k++) c.step(1 / 30)
            secs++
            worstSlope = Math.max(worstSlope, c.ground.maxSlope())
        }
        for (let k = 0; k < 30 * 60; k++) c.step(1 / 30) // one more minute at the cap
        return { means60: means.map((m) => +m.toFixed(2)), monotonic, secondsToCap: secs, capMean: c.ground.mean(), capMax: c.ground.max(), maxPile, worstSlope, REPOSE }
    })
    const capOk = r.capMax <= r.maxPile * 1.1 && r.capMean >= r.maxPile * 0.9
    const pass = r.monotonic && r.means60[59] > r.means60[0] && capOk && r.worstSlope <= r.REPOSE * 1.05
    record(4, "Accumulation grows monotonically over 60 s, caps at Max pile (±10%), repose holds the slope", pass, {
        meanHeightAt10sIntervals: r.means60.filter((_, i) => i % 10 === 9),
        monotonic: r.monotonic,
        simulatedSecondsToReach90PctOfCap: r.secondsToCap,
        meanAtCap: +r.capMean.toFixed(2),
        maxAtCap: +r.capMax.toFixed(2),
        maxPile: r.maxPile,
        worstNeighbourSlopePx: +r.worstSlope.toFixed(3),
        reposeThresholdPx: r.REPOSE,
    })
}

// Gate 5: melt
{
    const r = await sim.page.evaluate(() => {
        const { SnowSim, MELT_PRESETS } = window.__snowdriftLib
        const run = (meltRate) => {
            const s = new SnowSim(1280, 800, { intensity: 0, flakeSize: 1, fallSpeed: 1, sway: 50, wind: 0, gustiness: 0, accumulation: true, maxPile: 40, meltRate, sparkle: false }, 9)
            s.seedCalm(0.8)
            const before = s.ground.mean()
            for (let k = 0; k < 120 * 30; k++) s.step(1 / 30) // two simulated minutes
            return { before, after: s.ground.mean() }
        }
        return { thaw: run(MELT_PRESETS.thaw), still: run(MELT_PRESETS.still), presets: MELT_PRESETS }
    })
    const lossThaw = 1 - r.thaw.after / r.thaw.before
    const lossStill = 1 - r.still.after / r.still.before
    record(5, "Melt: Thaw loses ≥50% in the window; Still loses none", lossThaw >= 0.5 && Math.abs(lossStill) < 1e-6, {
        windowSimulatedSeconds: 120,
        thaw: { before: +r.thaw.before.toFixed(2), after: +r.thaw.after.toFixed(2), loss: +(lossThaw * 100).toFixed(1) + "%" },
        still: { before: +r.still.before.toFixed(2), after: +r.still.after.toFixed(2), loss: +(lossStill * 100).toFixed(3) + "%" },
        meltPresetsPxPerMin: r.presets,
    })
}

// Gate 10: resize resampling (pure part + a live Section resize below)
await sim.ctx.close()

// ── Gate 6: ledges + fallback ──
{
    const run = async (selector) => {
        const o = await open(`fixture.html?${q({ qa: "1", manual: "1", selector, props: { intensity: 80, wind: 0, gustiness: 0 } })}`)
        await o.page.waitForTimeout(300)
        const r = await o.page.evaluate(() => {
            const i = window.__snowdrift[0]
            i.scanLedges()
            for (let k = 0; k < 60 * 60; k++) i.step(1 / 60)
            i.render()
            const els = Array.from(document.querySelectorAll(".card"))
            return {
                ledges: i.sim.ledges.map((l) => {
                    const er = l.el.getBoundingClientRect()
                    return { mean: +l.field.mean().toFixed(2), x0: l.x0, x1: +l.x1.toFixed(1), top: +l.top.toFixed(1), elTop: +er.top.toFixed(1), elLeft: +er.left.toFixed(1), elRight: +er.right.toFixed(1) }
                }),
                ground: +i.sim.ground.mean().toFixed(2),
                cards: els.length,
            }
        })
        await o.page.screenshot({ path: path.join(shots, `gate06-ledges-${selector ? selector.replace(/[^a-z]/gi, "") || "invalid" : "none"}.png`) })
        await o.ctx.close()
        return { ...r, errors: o.errors }
    }
    const match = await run(".card")
    const nomatch = await run(".does-not-exist")
    const invalid = await run("[[[not valid")
    // Scoping ("Search inside") and read-only targeting
    const scoped = async (ledgeScope) => {
        const o = await open(`fixture.html?${q({ qa: "1", manual: "1", selector: ".card", props: { intensity: 80, ledgeScope } })}`)
        await o.page.waitForTimeout(300)
        const r = await o.page.evaluate(() => {
            const snap = () => Array.from(document.querySelectorAll(".card")).map((el) => el.outerHTML + "|" + el.getAttribute("style")).join("\n")
            const before = snap()
            const i = window.__snowdrift[0]
            // Spy: Snowdrift must never query the document itself
            let docQueries = 0
            const dqsa = Document.prototype.querySelectorAll
            const dqs = Document.prototype.querySelector
            Document.prototype.querySelectorAll = function (...a) { docQueries++; return dqsa.apply(this, a) }
            Document.prototype.querySelector = function (...a) { docQueries++; return dqs.apply(this, a) }
            i.scanLedges()
            Document.prototype.querySelectorAll = dqsa
            Document.prototype.querySelector = dqs
            for (let k = 0; k < 60 * 20; k++) i.step(1 / 60)
            i.render()
            const first = document.querySelector(".fixture-section")
            return { ledges: i.sim.ledges.length, allInScope: i.sim.ledges.every((l) => !!first && first.contains(l.el)), untouched: snap() === before, docQueries }
        })
        await o.ctx.close()
        return { ...r, errors: o.errors }
    }
    const inScope = await scoped(".fixture-section")
    const missingScope = await scoped("#no-such-container")
    const pageWide = await scoped("")
    // A Section only sees its own frame: a container elsewhere on the page is out of reach
    const sectionOutside = await (async () => {
        const o = await open(`fixture.html?${q({ qa: "1", manual: "1", mode: "section", selector: ".card", props: { ledgeScope: ".fixture-section" } })}`)
        await o.page.waitForTimeout(300)
        const r = await o.page.evaluate(() => {
            const i = window.__snowdrift[0]
            i.scanLedges()
            return { ledges: i.sim.ledges.length }
        })
        await o.ctx.close()
        return r
    })()
    const scopeOk = inScope.ledges >= 1 && inScope.allInScope && missingScope.ledges === 0 && pageWide.ledges > inScope.ledges && sectionOutside.ledges === 0 && [inScope, missingScope, pageWide].every((x) => x.untouched && x.docQueries === 0 && x.errors.length === 0)
    const visible = match.ledges.filter((l) => l.elTop > 0 && l.elTop < 800)
    const aligned = match.ledges.every((l) => Math.abs(l.top - l.elTop) < 0.6 && Math.abs(l.x0 - Math.max(0, l.elLeft)) < 0.6)
    const accumulated = visible.length > 0 && visible.every((l) => l.mean > 0.5)
    const pass = accumulated && aligned && nomatch.ledges.length === 0 && invalid.ledges.length === 0 && nomatch.ground > 0 && invalid.ground > 0 && [match, nomatch, invalid].every((x) => x.errors.length === 0) && scopeOk
    record(6, "Ledges: matching elements accumulate on their top edges; non-matching/invalid selectors fall back to ground-only, no errors; the search is scoped to Snowdrift's own frame, never the document; matched elements are never modified", pass, {
        scoping: { searchInsideFirstSection: inScope, missingContainer: missingScope, ownFrameDefault: pageWide, sectionScopeOutsideItsFrame: sectionOutside, note: "docQueries counts Document.querySelector(All) calls during a scan; must be 0" },
        matching: { ledges: match.ledges.length, visibleLedgeMeans: visible.map((l) => l.mean), alignedToElementTop: aligned, groundMean: match.ground },
        nonMatching: { ledges: nomatch.ledges.length, groundMean: nomatch.ground, errors: nomatch.errors },
        invalidSelector: { ledges: invalid.ledges.length, groundMean: invalid.ground, errors: invalid.errors },
        screenshots: ["screenshots/gate06-ledges-card.png", "screenshots/gate06-ledges-doesnotexist.png", "screenshots/gate06-ledges-notvalid.png"],
    })
}

// ── Gate 7: overlay geometry after scrolling 1000 px ──
{
    const o = await open(`fixture.html?${q({ qa: "1", manual: "1", selector: '[data-framer-name="Nav"], .card', props: { intensity: 90 } })}`)
    await o.page.waitForTimeout(300)
    await o.page.evaluate(() => {
        const i = window.__snowdrift[0]
        i.scanLedges()
        for (let k = 0; k < 60 * 45; k++) i.step(1 / 60)
        i.render()
    })
    await o.page.screenshot({ path: path.join(shots, "gate07-before-scroll.png") })
    await o.page.evaluate(() => window.scrollTo(0, 1000))
    await o.page.waitForTimeout(50) // before the scroll-settle re-scan
    const measure = () =>
        o.page.evaluate(() => {
            const i = window.__snowdrift[0]
            i.render() // positions ledges for the current scroll
            return i.sim.ledges.map((l) => ({ name: l.el.getAttribute("data-framer-name") || l.el.className, ledgeTop: l.top, elementTop: l.el.getBoundingClientRect().top, mean: l.field.mean() }))
        })
    const before = await measure()
    await o.page.waitForTimeout(400) // after the re-scan
    await o.page.evaluate(() => {
        const i = window.__snowdrift[0]
        for (let k = 0; k < 60 * 30; k++) i.step(1 / 60) // let snow land on the newly visible cards
    })
    const after = await measure()
    await o.page.screenshot({ path: path.join(shots, "gate07-after-scroll-1000.png") })
    await o.ctx.close()
    const err = (arr) => Math.max(...arr.map((l) => Math.abs(l.ledgeTop - l.elementTop)))
    const pass = before.length > 0 && err(before) < 0.5 && err(after) < 0.5 && after.some((l) => l.mean > 0.5 && l.elementTop > 0 && l.elementTop < 800)
    record(7, "Overlay geometry: after scrolling 1000 px, ledges sit exactly on their elements", pass, {
        ledgesBeforeRescan: before.length,
        maxOffsetPxBeforeRescan: +err(before).toFixed(3),
        maxOffsetPxAfterRescan: +err(after).toFixed(3),
        screenshots: ["screenshots/gate07-before-scroll.png", "screenshots/gate07-after-scroll-1000.png"],
    })
}

// ── Gate 8: reduced motion, Calm scene ──
{
    // The old "Owner's full effect" value is passed on purpose: nothing overrides the visitor's setting
    const o = await open(`fixture.html?${q({ qa: "1", selector: ".card", bg: "night", props: { reducedMotion: "full" } })}`, { reduced: true })
    await o.page.waitForTimeout(800)
    const read = () =>
        o.page.evaluate(() => {
            const i = window.__snowdrift[0]
            const c = i.canvas
            const g = c.getContext("2d")
            const img = g.getImageData(0, 0, c.width, c.height).data
            // Painted pixels in the top 60% of the canvas (falling-flake zone, excluding ledge strips)
            let upper = 0
            let lower = 0
            const ledgeRows = new Set()
            const dpr = c.width / i.sim.w
            for (const l of i.sim.ledges) for (let y = Math.floor((l.top - 26) * dpr); y <= Math.ceil((l.top + 8) * dpr); y++) ledgeRows.add(y) // pile + its halo
            for (let y = 0; y < c.height; y++) {
                for (let x = 0; x < c.width; x += 2) {
                    const a = img[(y * c.width + x) * 4 + 3]
                    if (!a) continue
                    if (y > c.height * 0.85) lower++
                    else if (!ledgeRows.has(y)) upper++
                }
            }
            let hash = 0
            for (let k = 0; k < img.length; k += 97) hash = (hash * 31 + img[k]) >>> 0
            return { running: i.isRunning(), upper, lower, hash, groundMean: i.sim.ground.mean(), t: i.sim.t }
        })
    const a = await read()
    await o.page.waitForTimeout(1500)
    const b = await read()
    await o.page.screenshot({ path: path.join(shots, "gate08-reduced-motion-calm.png") })
    await o.ctx.close()
    const pass = !a.running && a.upper === 0 && a.lower > 0 && a.hash === b.hash && a.t === 0
    record(8, "Reduced motion is always respected: no falling flakes, a static pile renders (even with a leftover 'full' value)", pass, {
        loopRunning: a.running,
        paintedPixelsInFallingZone: a.upper,
        paintedPixelsInPileZone: a.lower,
        groundMeanPx: +a.groundMean.toFixed(2),
        frameIdenticalAfter1500ms: a.hash === b.hash,
        simulatedTime: a.t,
        screenshot: "screenshots/gate08-reduced-motion-calm.png",
    })
}

// ── Gate 9: hidden tab ──
{
    const o = await open(`fixture.html?${q({ qa: "1", selector: ".card", props: { intensity: 80 } })}`)
    await o.page.waitForTimeout(2000)
    const snap = () => o.page.evaluate(() => {
        const i = window.__snowdrift[0]
        return { t: i.sim.t, ground: i.sim.ground.mean(), running: i.isRunning(), frames: window.__rafCount || 0 }
    })
    await o.page.evaluate(() => {
        // Count rAF callbacks the page receives
        const orig = window.requestAnimationFrame.bind(window)
        window.__rafCount = 0
        window.requestAnimationFrame = (cb) => orig((ts) => { window.__rafCount++; cb(ts) })
    })
    await o.page.waitForTimeout(300)
    const visibleBefore = await snap()
    await o.page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => true })
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" })
        document.dispatchEvent(new Event("visibilitychange"))
    })
    const hidden0 = await snap()
    await o.page.waitForTimeout(3000)
    const hidden1 = await snap()
    await o.page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => false })
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" })
        document.dispatchEvent(new Event("visibilitychange"))
    })
    await o.page.waitForTimeout(200)
    const back = await snap()
    await o.ctx.close()
    const pass = !hidden0.running && hidden1.t === hidden0.t && hidden1.ground === hidden0.ground && hidden1.frames - hidden0.frames <= 1 && back.running && back.t - hidden1.t < 0.4
    record(9, "Hidden tab: simulation time does not advance while hidden; no pile jump on return", pass, {
        simTimeWhenHidden: +hidden0.t.toFixed(3),
        simTimeAfter3sHidden: +hidden1.t.toFixed(3),
        groundMeanUnchanged: hidden1.ground === hidden0.ground,
        animationFramesWhileHidden: hidden1.frames - hidden0.frames,
        resumed: back.running,
        simAdvanceInFirst200msBack: +(back.t - hidden1.t).toFixed(3),
    })
}

// ── Gate 10: resize 1200 → 700 px preserves the pile profile ──
{
    const o = await open(`fixture.html?${q({ qa: "1", manual: "1", mode: "section", boxw: "1200", props: { intensity: 0, maxPile: 60, melt: "still" } })}`)
    await o.page.waitForTimeout(400)
    const before = await o.page.evaluate(() => {
        const i = window.__snowdrift[0]
        const h = i.sim.ground.h
        // A recognisable profile: one big drift on the left, a smaller one on the right
        for (let k = 0; k < h.length; k++) {
            const u = k / (h.length - 1)
            h[k] = 50 * Math.exp(-(((u - 0.25) / 0.1) ** 2)) + 25 * Math.exp(-(((u - 0.75) / 0.08) ** 2)) + 4
        }
        i.render()
        return { w: i.sim.w, profile: Array.from(h) }
    })
    await o.page.screenshot({ path: path.join(shots, "gate10-before-resize-1200.png") })
    await o.page.evaluate(() => (document.getElementById("box").style.width = "700px"))
    await o.page.waitForTimeout(500)
    const after = await o.page.evaluate(() => {
        const i = window.__snowdrift[0]
        i.render()
        return { w: i.sim.w, profile: Array.from(i.sim.ground.h) }
    })
    await o.page.screenshot({ path: path.join(shots, "gate10-after-resize-700.png") })
    await o.ctx.close()
    // Compare shapes on normalised x
    const at = (p, u) => p[Math.round(u * (p.length - 1))]
    const us = Array.from({ length: 50 }, (_, k) => k / 49)
    const A = us.map((u) => at(before.profile, u))
    const B = us.map((u) => at(after.profile, u))
    const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length
    const ma = mean(A)
    const mb = mean(B)
    const corr = us.reduce((s, _, k) => s + (A[k] - ma) * (B[k] - mb), 0) / Math.sqrt(A.reduce((s, v) => s + (v - ma) ** 2, 0) * B.reduce((s, v) => s + (v - mb) ** 2, 0))
    const pass = before.w > 1100 && after.w < 750 && corr > 0.95 && mb > ma * 0.8
    record(10, "Resize: pile profile survives 1200→700 px (resampled, not zeroed)", pass, {
        widthBefore: before.w,
        widthAfter: after.w,
        columnsBefore: before.profile.length,
        columnsAfter: after.profile.length,
        profileCorrelation: +corr.toFixed(4),
        meanHeightBefore: +ma.toFixed(2),
        meanHeightAfter: +mb.toFixed(2),
        screenshots: ["screenshots/gate10-before-resize-1200.png", "screenshots/gate10-after-resize-700.png"],
    })
}

// ── Gate 11: frame budget ──
{
    const o = await open(`fixture.html?${q({ qa: "1", selector: '[data-framer-name="Nav"], .card' })}`, { viewport: { width: 1920, height: 1080 } })
    await o.page.waitForTimeout(2500)
    const r = await o.page.evaluate(
        () =>
            new Promise((resolve) => {
                const i = window.__snowdrift[0]
                const deltas = []
                let last = 0
                const start = performance.now()
                const work0 = i.workTimes().length
                const tick = (ts) => {
                    if (last) deltas.push(ts - last)
                    last = ts
                    if (performance.now() - start < 6000) requestAnimationFrame(tick)
                    else resolve({ deltas, work: i.workTimes().slice(work0), flakes: i.sim.n, ledges: i.sim.ledges.length })
                }
                requestAnimationFrame(tick)
            })
    )
    await o.page.screenshot({ path: path.join(shots, "gate11-frame-budget-1920.png") })
    await o.ctx.close()
    const p = (arr, q) => {
        const s = [...arr].sort((a, b) => a - b)
        return s[Math.min(s.length - 1, Math.floor(q * s.length))]
    }
    const p95 = p(r.deltas, 0.95)
    record(11, "Frame budget: p95 frame time < 20 ms at defaults (Intensity 55), Overlay, three fixture sections", p95 < 20, {
        viewport: "1920x1080, DPR 1, headless Chromium (software raster)",
        frames: r.deltas.length,
        frameIntervalP50ms: +p(r.deltas, 0.5).toFixed(2),
        frameIntervalP95ms: +p95.toFixed(2),
        componentWorkP50ms: +p(r.work, 0.5).toFixed(2),
        componentWorkP95ms: +p(r.work, 0.95).toFixed(2),
        flakes: r.flakes,
        ledges: r.ledges,
    })
}

// ── Gate 12: every control changes what it names ──
{
    const o = await open(`controls.html?qa=1&manual=1&seed=21`, { reduced: false })
    const base = { intensity: 55, flakeSize: 1, fallSpeed: 1, sway: 50, wind: 10, gustiness: 35, accumulation: true, accumulateOn: "", maxPile: 36, melt: "slow", sparkle: true, flakeColor: "#FFFFFF", pileColor: "#F5F9FF", shadowTint: "#8FA6C4", opacity: 95, zIndex: 999, startSnow: 0 }
    const probe = async (props, steps = 600) =>
        o.page.evaluate(
            async ({ props, steps }) => {
                const idx = await window.mount(props)
                const i = window.__snowdrift[idx]
                i.scanLedges()
                for (let k = 0; k < steps; k++) i.step(1 / 60)
                i.render()
                const c = i.canvas
                const img = c.getContext("2d").getImageData(0, 0, c.width, c.height).data
                let hash = 0
                for (let k = 0; k < img.length; k += 13) hash = (hash * 31 + img[k]) >>> 0
                let alphaSum = 0
                for (let k = 3; k < img.length; k += 4) alphaSum += img[k]
                const cs = getComputedStyle(c)
                const n = i.sim.n
                let rSum = 0
                for (let k = 0; k < n; k++) rSum += i.sim.r[k]
                const per = [0, 0, 0]
                return {
                    hash,
                    alphaSum,
                    position: cs.position,
                    zIndex: cs.zIndex,
                    flakes: n,
                    meanR: n ? rSum / n : 0,
                    ground: i.sim.ground.mean(),
                    ledges: i.sim.ledges.length,
                    windNow: i.sim.windNow,
                    glints: i.sim.glints.length,
                    landed: i.sim.landed,
                    t: i.sim.t,
                    drift: i.sim.driftByLayer.reduce((a, b) => a + b, 0),
                    yMean: n ? Array.from(i.sim.y).reduce((a, b) => a + b, 0) / n : 0,
                }
            },
            { props, steps }
        )
    const cases = [
        ["mode", { mode: "section" }, { mode: "overlay" }, (a, b) => a.position === "absolute" && b.position === "fixed", "canvas position absolute → fixed"],
        ["intensity", { intensity: 20 }, { intensity: 90 }, (a, b) => b.flakes > a.flakes * 3, "flake count"],
        ["flakeSize", { flakeSize: 0.5 }, { flakeSize: 2 }, (a, b) => b.meanR > a.meanR * 3, "mean flake radius"],
        ["fallSpeed", { fallSpeed: 0.5, accumulation: false }, { fallSpeed: 2, accumulation: false }, (a, b) => b.landed > a.landed * 2, "flakes reaching the ground in 10 s"],
        ["sway", { sway: 0, wind: 0, gustiness: 0 }, { sway: 100, wind: 0, gustiness: 0 }, (a, b) => a.hash !== b.hash, "rendered frame differs"],
        ["wind", { wind: -80, gustiness: 0 }, { wind: 80, gustiness: 0 }, (a, b) => a.drift < 0 && b.drift > 0, "net drift direction"],
        ["gustiness", { gustiness: 0, wind: 0 }, { gustiness: 100, wind: 0 }, (a, b) => Math.abs(b.windNow) > 1 && Math.abs(a.windNow) < 1e-9, "wind at t=10 s"],
        ["accumulation", { accumulation: false }, { accumulation: true }, (a, b) => a.ground === 0 && b.ground > 0, "ground pile"],
        ["accumulateOn", { accumulateOn: "" }, { accumulateOn: ".card" }, (a, b) => a.ledges === 0 && b.ledges >= 1, "ledge count"],
        ["ledgeScope", { accumulateOn: ".card", ledgeScope: "" }, { accumulateOn: ".card", ledgeScope: "#no-such-container" }, (a, b) => a.ledges >= 1 && b.ledges === 0, "ledge count"],
        ["maxPile", { maxPile: 4, startSnow: 100 }, { maxPile: 80, startSnow: 100 }, (a, b) => b.ground > a.ground * 5, "pile height at cap"],
        ["melt", { melt: "still", startSnow: 80, intensity: 0 }, { melt: "fast", startSnow: 80, intensity: 0 }, (a, b) => b.ground < a.ground, "pile after 10 s"],
        ["startSnow", { startSnow: 0, intensity: 0 }, { startSnow: 80, intensity: 0 }, (a, b) => a.ground === 0 && b.ground > 10, "initial pile"],
        ["sparkle", { sparkle: false, startSnow: 60 }, { sparkle: true, startSnow: 60 }, (a, b) => a.glints === 0 && b.glints > 0, "live glints"],
        ["flakeColor", { flakeColor: "#FFFFFF" }, { flakeColor: "#FF0000" }, (a, b) => a.hash !== b.hash, "rendered frame differs"],
        ["pileColor", { pileColor: "#F5F9FF", startSnow: 60 }, { pileColor: "#00FF00", startSnow: 60 }, (a, b) => a.hash !== b.hash, "rendered frame differs"],
        ["shadowTint", { shadowTint: "#8FA6C4", startSnow: 60 }, { shadowTint: "#FF00FF", startSnow: 60 }, (a, b) => a.hash !== b.hash, "rendered frame differs"],
        ["opacity", { opacity: 30, startSnow: 50 }, { opacity: 100, startSnow: 50 }, (a, b) => b.alphaSum > a.alphaSum * 1.8, "total painted alpha"],
        ["zIndex", { mode: "overlay", zIndex: 5 }, { mode: "overlay", zIndex: 4242 }, (a, b) => a.zIndex === "5" && b.zIndex === "4242", "overlay canvas z-index"],
    ]
    const table = []
    for (const [name, A, B, check, what] of cases) {
        const a = await probe({ ...base, ...A })
        const b = await probe({ ...base, ...B })
        table.push({ control: name, measured: what, pass: !!check(a, b) })
    }
    await o.ctx.close()
    record(12, "Every control changes what it names", table.every((r) => r.pass) && table.length === 19, { controls: table.length, table })
}

// ── Gate 13: static renders start nothing and show a still fallback ──
{
    // Counts animation frames, intervals and DOM queries from the moment the page loads
    const init = () => {
        const w = window
        w.__counts = { raf: 0, interval: 0, query: 0 }
        const raf = w.requestAnimationFrame.bind(w)
        w.requestAnimationFrame = (cb) => (w.__counts.raf++, raf(cb))
        const si = w.setInterval.bind(w)
        w.setInterval = (...a) => (w.__counts.interval++, si(...a))
        for (const proto of [Document.prototype, Element.prototype]) {
            const qsa = proto.querySelectorAll
            const qs = proto.querySelector
            proto.querySelectorAll = function (...a) { w.__counts.query++; return qsa.apply(this, a) }
            proto.querySelector = function (...a) { w.__counts.query++; return qs.apply(this, a) }
        }
    }
    const runs = {}
    for (const [target, mode] of [["CANVAS", "overlay"], ["EXPORT", "section"], ["THUMBNAIL", "overlay"]]) {
        const o = await open(`fixture.html?${q({ qa: "1", target, mode, selector: ".card", props: { intensity: 80, startSnow: 40 } })}`, { init, wait: false })
        await o.page.waitForTimeout(1200)
        runs[`${target}-${mode}`] = await o.page.evaluate(() => ({
            ...window.__counts,
            liveCanvases: document.querySelectorAll("canvas[data-snowdrift]").length,
            staticFallbacks: document.querySelectorAll("[data-snowdrift-static] circle").length > 0 ? 1 : 0,
            engines: (window.__snowdrift || []).length,
        }))
        runs[`${target}-${mode}`].errors = o.errors
        if (mode === "section") await o.page.screenshot({ path: path.join(shots, "gate13-static-export.png") })
        await o.ctx.close()
    }
    const pass = Object.values(runs).every((r) => r.raf === 0 && r.interval === 0 && r.query === 0 && r.liveCanvases === 0 && r.staticFallbacks === 1 && r.engines === 0 && r.errors.length === 0)
    record(13, "Static renders (editor canvas, export, thumbnail): a still SVG fallback, with no animation frames, intervals or DOM queries from Snowdrift", pass, {
        runs,
        note: "Counts cover the whole page after load; the fixture page itself requests none.",
        screenshot: "screenshots/gate13-static-export.png",
    })
}

// ── Editor zoom: a Section inside a CSS-scaled ancestor sizes to its layout box ──
let zoom
{
    const o = await open(`controls.html?qa=1&manual=1&seed=21`)
    zoom = await o.page.evaluate(async () => {
        const idx = await window.mount({ accumulateOn: ".card", startSnow: 50 }, { scale: 0.4 })
        await new Promise((r) => setTimeout(r, 300))
        const i = window.__snowdrift[idx]
        i.scanLedges()
        const l = i.sim.ledges[0]
        return { simW: i.sim.w, simH: i.sim.h, layoutW: 480, layoutH: 320, ledge: l ? { x0: l.x0, x1: l.x1, top: l.top } : null, expectedLedge: { x0: 60, x1: 360, top: 150 } }
    })
    zoom.pass = Math.abs(zoom.simW - 480) < 1 && Math.abs(zoom.simH - 320) < 1 && !!zoom.ledge && Math.abs(zoom.ledge.x0 - 60) < 1 && Math.abs(zoom.ledge.x1 - 360) < 1 && Math.abs(zoom.ledge.top - 150) < 1
    console.log(`${zoom.pass ? "PASS" : "FAIL"}  extra. Section under 0.4× CSS zoom sizes to its layout box`)
    await o.ctx.close()
}

// ── Readability screenshots: white, cream, dark, photographic ──
const backgrounds = []
for (const bg of ["white", "cream", "dark", "photo", "night"]) {
    const o = await open(`fixture.html?${q({ qa: "1", manual: "1", bg, selector: '[data-framer-name="Nav"], .card', props: { intensity: 70 } })}`)
    await o.page.waitForTimeout(400)
    await o.page.evaluate(() => {
        const i = window.__snowdrift[0]
        i.scanLedges()
        for (let k = 0; k < 60 * 120; k++) i.step(1 / 60)
        i.render()
    })
    const file = `readability-${bg}.png`
    await o.page.screenshot({ path: path.join(shots, file) })
    backgrounds.push(`screenshots/${file}`)
    await o.ctx.close()
}

// ── Pointer transparency: page text selectable, buttons clickable under Overlay ──
let pointer
{
    const o = await open(`fixture.html?${q({ qa: "1", selector: ".card", props: { intensity: 100, startSnow: 100 } })}`)
    await o.page.waitForTimeout(800)
    await o.page.click("#btn-1")
    const hit = await o.page.evaluate(() => {
        const b = document.getElementById("btn-1").getBoundingClientRect()
        const el = document.elementFromPoint(b.left + 5, b.top + 5)
        return { topElement: el.id || el.tagName, canvasPointerEvents: getComputedStyle(document.querySelector("canvas[data-snowdrift]")).pointerEvents }
    })
    await o.page.evaluate(() => document.getElementById("selectable-text").scrollIntoView())
    await o.page.dblclick("#selectable-text")
    const selected = await o.page.evaluate(() => String(window.getSelection()))
    const clicks = await o.page.evaluate(() => window.__clicks || 0)
    pointer = { clicks, ...hit, selectedText: selected, pass: clicks === 1 && hit.topElement === "btn-1" && selected.length > 0 && hit.canvasPointerEvents === "none" }
    await o.ctx.close()
}

await browser.close()
srv.close()

const out = {
    product: "Snowdrift",
    component: "component/Snowdrift.tsx",
    ranAt: started,
    environment: { runner: "harness/qa.mjs", browser: "Chromium (Playwright, headless)", note: "Gates run against the component source bundled with a `framer` stand-in (harness/shim/framer.tsx). Framer-side checks are tracked separately in SUBMISSION_CHECKLIST.md." },
    allPass: results.every((r) => r.pass),
    gates: results,
    extra: {
        readabilityScreenshots: backgrounds,
        pointerTransparency: pointer,
        editorZoom: zoom,
    },
}
fs.writeFileSync(path.join(here, "qa-results.json"), JSON.stringify(out, null, 2) + "\n")
console.log(`\n${results.filter((r) => r.pass).length}/${results.length} gates pass · pointer transparency ${pointer.pass ? "PASS" : "FAIL"} → harness/qa-results.json`)
process.exit(out.allPass && pointer.pass && zoom.pass ? 0 : 1)
