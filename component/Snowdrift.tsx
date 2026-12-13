// Snowdrift — realistic snow that piles up.
// A Framer code component. One canvas, no assets, no network, pointer-transparent.
// Dependencies: react, react-dom, framer (property controls only).

import * as React from "react"
import { createPortal } from "react-dom"
import { addPropertyControls, ControlType, RenderTarget, useIsStaticRenderer } from "framer"

// ─────────────────────────────────────────────────────────────────────────────
// Tuned simulation constants (see DECISION_LOG D11–D14 for the evidence)
// ─────────────────────────────────────────────────────────────────────────────

/** Flakes at Intensity 100 on a 1920×1080 area. */
const FLAKES_AT_FULL_HD = 1800
/** Area factor is clamped so huge monitors never exceed the hard cap. */
const AREA_FACTOR_MAX = 1.3
/** Absolute ceiling on live flakes, whatever the area or intensity. */
const HARD_CAP = Math.round(FLAKES_AT_FULL_HD * AREA_FACTOR_MAX)
const FULL_HD_AREA = 1920 * 1080
/** Heightfield column width in CSS px. */
const COL = 4
/** Repose threshold: max height difference between neighbour columns (px). */
const REPOSE = 2.4
/** Deposit volume per landed flake = radius × this (px·columns), spread over five columns. */
const DEPOSIT_GAIN = 2.2
const SPREAD = [0.1, 0.2, 0.4, 0.2, 0.1]
/** Repose passes run until the field settles, up to this many per tick. */
const REPOSE_MAX_PASSES = 8
/** Ledges hold a thinner cap than the ground. */
const LEDGE_CAP_RATIO = 0.3
const LEDGE_CAP_MIN = 4
const LEDGE_MAX = 40
const LEDGE_MIN_WIDTH = 24
const RESCAN_MS = 2000
/** Max wind speed in px/s at Wind ±100. */
const WIND_MAX = 120
/** Extra gust amplitude in px/s at Gustiness 100. */
const GUST_MAX = 140
const DPR_CAP = 2

/** Melt presets in px per minute. */
const MELT_PRESETS: Record<string, number> = {
    still: 0,
    slow: 1.5,
    thaw: 12,
    fast: 40,
}

interface LayerSpec {
    share: number
    rMin: number
    rMax: number
    vMin: number
    vMax: number
    alpha: number
    blur: number
    sway: number
    wind: number
    lands: { ground: boolean; ledges: boolean }
}

/** Far / mid / near. Mix fixed at 50 / 35 / 15. */
const LAYERS: LayerSpec[] = [
    { share: 0.5, rMin: 0.8, rMax: 1.6, vMin: 26, vMax: 40, alpha: 0.5, blur: 1, sway: 6, wind: 0.4, lands: { ground: true, ledges: false } },
    { share: 0.35, rMin: 1.6, rMax: 2.8, vMin: 46, vMax: 70, alpha: 0.75, blur: 0.5, sway: 12, wind: 0.7, lands: { ground: true, ledges: true } },
    { share: 0.15, rMin: 2.8, rMax: 4.6, vMin: 80, vMax: 120, alpha: 0.95, blur: 0, sway: 20, wind: 1, lands: { ground: true, ledges: true } },
]

// ─────────────────────────────────────────────────────────────────────────────
// Settings
// ─────────────────────────────────────────────────────────────────────────────

interface SnowSettings {
    intensity: number // 0–100
    flakeSize: number // 0.5–2
    fallSpeed: number // 0.5–2
    sway: number // 0–100
    wind: number // −100–100
    gustiness: number // 0–100
    accumulation: boolean
    maxPile: number // px
    meltRate: number // px/min
    sparkle: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// Small utilities
// ─────────────────────────────────────────────────────────────────────────────

/** Deterministic PRNG so the harness can replay a scene exactly. */
function mulberry32(seed: number) {
    let a = seed >>> 0
    return function () {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

/** Layered sines between ~4 s and ~20 s. Returns roughly −1…1. */
function gustNoise(t: number) {
    const TAU = Math.PI * 2
    return (
        0.4 * Math.sin((TAU * t) / 4.7 + 0.3) +
        0.35 * Math.sin((TAU * t) / 11.3 + 1.3) +
        0.25 * Math.sin((TAU * t) / 19.1 + 2.1)
    )
}

/** Resample a height profile to a new column count, keeping its shape. */
function resample(src: Float32Array, n: number): Float32Array {
    const out = new Float32Array(Math.max(1, n))
    if (src.length === 0) return out
    if (src.length === 1) {
        out.fill(src[0])
        return out
    }
    for (let i = 0; i < out.length; i++) {
        const p = out.length === 1 ? 0 : (i / (out.length - 1)) * (src.length - 1)
        const i0 = Math.floor(p)
        const i1 = Math.min(src.length - 1, i0 + 1)
        const f = p - i0
        out[i] = src[i0] * (1 - f) + src[i1] * f
    }
    return out
}

// ─────────────────────────────────────────────────────────────────────────────
// Heightfield: deposit, repose, melt, wind erosion
// ─────────────────────────────────────────────────────────────────────────────

class Heightfield {
    h: Float32Array
    cap: number
    /** Per-column cap variation (0.88–1.0 × cap) so a full pile undulates instead of going flat. */
    capShape: Float32Array
    /** Ledges shed snow off their ends; the ground is walled. */
    openEnds: boolean

    constructor(cols: number, cap: number, openEnds: boolean) {
        this.h = new Float32Array(Math.max(1, cols))
        this.cap = cap
        this.openEnds = openEnds
        this.capShape = makeCapShape(this.h.length)
    }

    get cols() {
        return this.h.length
    }

    resize(cols: number) {
        if (cols === this.h.length) return
        this.h = resample(this.h, cols)
        this.capShape = makeCapShape(cols)
    }

    deposit(col: number, amount: number) {
        const h = this.h
        const n = h.length
        for (let k = -2; k <= 2; k++) {
            const i = col + k
            if (i < 0 || i >= n) continue
            h[i] = Math.min(this.cap * this.capShape[i], h[i] + amount * SPREAD[k + 2])
        }
    }

    /** Shed height to lower neighbours beyond the repose slope, until settled. */
    repose(passes = REPOSE_MAX_PASSES) {
        const h = this.h
        const n = h.length
        for (let p = 0; p < passes; p++) {
            const forward = p % 2 === 0
            let moved = 0
            for (let s = 0; s < n - 1; s++) {
                const i = forward ? s : n - 2 - s
                const d = h[i] - h[i + 1]
                if (d > REPOSE) {
                    const m = (d - REPOSE) * 0.5
                    h[i] -= m
                    h[i + 1] += m
                    moved = Math.max(moved, m)
                } else if (d < -REPOSE) {
                    const m = (-d - REPOSE) * 0.5
                    h[i + 1] -= m
                    h[i] += m
                    moved = Math.max(moved, m)
                }
            }
            if (this.openEnds && n > 0) {
                // Virtual zero-height neighbours past both ends: snow slides off.
                if (h[0] > REPOSE) h[0] = REPOSE + (h[0] - REPOSE) * 0.5
                if (h[n - 1] > REPOSE) h[n - 1] = REPOSE + (h[n - 1] - REPOSE) * 0.5
            }
            if (moved < 0.005) break
        }
    }

    melt(pxPerSec: number, dt: number) {
        if (pxPerSec <= 0) return
        const d = pxPerSec * dt
        const h = this.h
        for (let i = 0; i < h.length; i++) h[i] = h[i] > d ? h[i] - d : 0
    }

    /** Above a wind threshold, exposed crests lose a little snow downwind. */
    erode(wind: number, dt: number) {
        const strength = Math.abs(wind)
        if (strength < 60) return
        const dir = wind > 0 ? 1 : -1
        const rate = ((strength - 60) / 60) * 0.6 * dt
        const h = this.h
        const n = h.length
        for (let i = 1; i < n - 1; i++) {
            if (h[i] > h[i - 1] && h[i] > h[i + 1] && h[i] > 1) {
                const m = Math.min(rate, h[i] * 0.05)
                const j = i + dir
                h[i] -= m
                if (j >= 0 && j < n) h[j] = Math.min(this.cap * this.capShape[j], h[j] + m)
            }
        }
    }

    mean() {
        let s = 0
        for (let i = 0; i < this.h.length; i++) s += this.h[i]
        return s / this.h.length
    }

    maxSlope() {
        let m = 0
        for (let i = 0; i < this.h.length - 1; i++) m = Math.max(m, Math.abs(this.h[i] - this.h[i + 1]))
        return m
    }

    max() {
        let m = 0
        for (let i = 0; i < this.h.length; i++) m = Math.max(m, this.h[i])
        return m
    }
}

/** Smooth, deterministic undulation in 0.88–1.0, wavelength ~60–200 px. */
function makeCapShape(n: number) {
    const a = new Float32Array(Math.max(1, n))
    for (let i = 0; i < a.length; i++) {
        const x = i * COL
        const w = 0.5 + 0.3 * Math.sin(x / 31 + 0.7) + 0.2 * Math.sin(x / 11.7 + 2.3)
        a[i] = 0.88 + 0.12 * w
    }
    return a
}

// ─────────────────────────────────────────────────────────────────────────────
// Ledges: owner elements that collect snow on their top edges
// ─────────────────────────────────────────────────────────────────────────────

interface Ledge {
    el: Element | null
    /** Left/right/top in snow-area coordinates (CSS px), already scroll-adjusted. */
    x0: number
    x1: number
    top: number
    field: Heightfield
}

// ─────────────────────────────────────────────────────────────────────────────
// The simulation (pure: no DOM; the component feeds it geometry)
// ─────────────────────────────────────────────────────────────────────────────

class SnowSim {
    w = 0
    h = 0
    t = 0
    rng: () => number
    s: SnowSettings
    // Flake structure-of-arrays for cache-friendly updates
    n = 0
    x = new Float32Array(0)
    y = new Float32Array(0)
    r = new Float32Array(0)
    v = new Float32Array(0)
    phase = new Float32Array(0)
    swayF = new Float32Array(0)
    spin = new Float32Array(0)
    layer = new Uint8Array(0)
    ground: Heightfield
    ledges: Ledge[] = []
    glints: { x: number; y: number; life: number; ledge: number; col: number }[] = []
    glintAcc = 0
    windNow = 0
    /** Accumulated horizontal travel per layer (for QA drift checks). */
    driftByLayer = [0, 0, 0]
    landed = 0

    constructor(w: number, h: number, settings: SnowSettings, seed = Date.now()) {
        this.rng = mulberry32(seed)
        this.s = settings
        this.ground = new Heightfield(Math.ceil(w / COL) + 1, settings.maxPile, false)
        this.resize(w, h)
    }

    targetCount() {
        const area = Math.max(0, this.w * this.h)
        const factor = Math.min(AREA_FACTOR_MAX, area / FULL_HD_AREA)
        const n = Math.round(FLAKES_AT_FULL_HD * (this.s.intensity / 100) * factor)
        return Math.max(0, Math.min(HARD_CAP, n))
    }

    resize(w: number, h: number) {
        const oldW = this.w
        const oldH = this.h
        this.w = Math.max(1, w)
        this.h = Math.max(1, h)
        this.ground.resize(Math.ceil(this.w / COL) + 1)
        // Keep existing flakes in place proportionally
        if (oldW > 0 && oldH > 0) {
            const sx = this.w / oldW
            const sy = this.h / oldH
            for (let i = 0; i < this.n; i++) {
                this.x[i] *= sx
                this.y[i] *= sy
            }
        }
        this.syncCount()
    }

    applySettings(s: SnowSettings) {
        this.s = s
        this.ground.cap = s.maxPile
        for (const l of this.ledges) l.field.cap = ledgeCap(s.maxPile)
        this.syncCount()
    }

    /** Grow or shrink the flake pool to the target count. */
    syncCount() {
        const target = this.targetCount()
        if (target === this.n) return
        const grow = (a: Float32Array) => {
            const b = new Float32Array(target)
            b.set(a.subarray(0, Math.min(a.length, target)))
            return b
        }
        const old = this.n
        this.x = grow(this.x)
        this.y = grow(this.y)
        this.r = grow(this.r)
        this.v = grow(this.v)
        this.phase = grow(this.phase)
        this.swayF = grow(this.swayF)
        this.spin = grow(this.spin)
        const l = new Uint8Array(target)
        l.set(this.layer.subarray(0, Math.min(this.layer.length, target)))
        this.layer = l
        this.n = target
        for (let i = old; i < target; i++) this.spawn(i, true)
    }

    pickLayer() {
        const u = this.rng()
        if (u < LAYERS[0].share) return 0
        if (u < LAYERS[0].share + LAYERS[1].share) return 1
        return 2
    }

    spawn(i: number, anywhere: boolean) {
        const rng = this.rng
        const li = this.pickLayer()
        const L = LAYERS[li]
        this.layer[i] = li
        this.r[i] = (L.rMin + rng() * (L.rMax - L.rMin)) * this.s.flakeSize
        this.v[i] = L.vMin + rng() * (L.vMax - L.vMin)
        this.phase[i] = rng() * Math.PI * 2
        this.swayF[i] = 0.6 + rng() * 0.9
        this.spin[i] = (rng() - 0.5) * 2
        // Spawn across a widened band so wind never leaves an empty edge
        const pad = this.w * 0.15
        this.x[i] = -pad + rng() * (this.w + pad * 2)
        this.y[i] = anywhere ? rng() * this.h : -10 - rng() * 40
    }

    wind(t: number) {
        const base = (this.s.wind / 100) * WIND_MAX
        return base + (this.s.gustiness / 100) * GUST_MAX * gustNoise(t)
    }

    /** Advance the simulation by dt seconds (frame-rate independent). */
    step(dt: number, opts: { flakes: boolean } = { flakes: true }) {
        if (dt <= 0) return
        this.t += dt
        const s = this.s
        const wind = this.wind(this.t)
        this.windNow = wind
        const swayAmt = s.sway / 100
        const fall = s.fallSpeed
        const ground = this.ground
        const gh = ground.h
        const H = this.h
        const W = this.w
        const pad = W * 0.15

        if (opts.flakes) {
            for (let i = 0; i < this.n; i++) {
                const li = this.layer[i]
                const L = LAYERS[li]
                const w = this.swayF[i]
                const vx = wind * L.wind + L.sway * swayAmt * w * Math.cos(this.phase[i] + this.t * w)
                const dx = vx * dt
                const py = this.y[i]
                this.x[i] += dx
                this.y[i] += this.v[i] * fall * dt
                this.driftByLayer[li] += dx
                // Horizontal wrap across the padded band
                if (this.x[i] < -pad) this.x[i] += W + pad * 2
                else if (this.x[i] > W + pad) this.x[i] -= W + pad * 2

                const fx = this.x[i]
                const fy = this.y[i]
                let landed = false

                // Ledges (mid and near flakes only — far flakes fall behind the page)
                if (s.accumulation && L.lands.ledges && this.ledges.length) {
                    for (let k = 0; k < this.ledges.length; k++) {
                        const lg = this.ledges[k]
                        if (fx < lg.x0 || fx > lg.x1) continue
                        const c = Math.floor((fx - lg.x0) / COL)
                        const surf = lg.top - (lg.field.h[c] || 0)
                        if (py < surf && fy >= surf) {
                            const drift = Math.round(wind * 0.015)
                            lg.field.deposit(clampInt(c + drift, 0, lg.field.cols - 1), this.r[i] * DEPOSIT_GAIN)
                            landed = true
                            break
                        }
                    }
                }

                // Ground
                if (!landed && fx >= 0 && fx <= W) {
                    const c = Math.floor(fx / COL)
                    const surf = H - (s.accumulation ? gh[c] || 0 : 0)
                    if (fy >= surf) {
                        if (s.accumulation) {
                            const drift = Math.round(wind * 0.015)
                            ground.deposit(clampInt(c + drift, 0, ground.cols - 1), this.r[i] * DEPOSIT_GAIN)
                        }
                        landed = true
                    }
                } else if (!landed && fy > H) {
                    landed = true
                }

                if (landed) {
                    this.landed++
                    this.spawn(i, false)
                }
            }
        }

        // Pile physics
        const meltPerSec = s.meltRate / 60
        ground.repose()
        ground.erode(wind, dt)
        ground.melt(meltPerSec, dt)
        for (const lg of this.ledges) {
            lg.field.repose()
            lg.field.erode(wind, dt)
            lg.field.melt(meltPerSec, dt)
        }

        // Sparkle: a few glints per second on the surfaces
        if (s.sparkle && opts.flakes) this.updateGlints(dt)
        else this.glints.length = 0
    }

    updateGlints(dt: number) {
        for (let i = this.glints.length - 1; i >= 0; i--) {
            this.glints[i].life -= dt / 0.45
            if (this.glints[i].life <= 0) this.glints.splice(i, 1)
        }
        const perSec = 2.5 + this.w / 500
        this.glintAcc += perSec * dt
        while (this.glintAcc >= 1) {
            this.glintAcc -= 1
            const surfaces = this.ledges.length + 1
            const pick = Math.floor(this.rng() * (surfaces + 1)) // ground weighted ×2
            const ledge = pick >= this.ledges.length ? -1 : pick
            const field = ledge < 0 ? this.ground : this.ledges[ledge].field
            const col = Math.floor(this.rng() * field.cols)
            if (field.h[col] > 2) this.glints.push({ x: 0, y: 0, life: 1, ledge, col })
        }
    }

    /** A gentle starting drift (calm scene, or the Start with snow control). */
    seedCalm(frac = 0.45) {
        const g = this.ground.h
        const target = this.s.maxPile * frac
        for (let i = 0; i < g.length; i++) {
            const u = i / g.length
            g[i] = Math.min(this.s.maxPile, target * (0.75 + 0.18 * Math.sin(u * 7.1 + 0.6) + 0.1 * Math.sin(u * 17.3)))
        }
        this.ground.repose(40)
        for (const lg of this.ledges) seedLedge(lg, Math.min(1, frac * 1.35))
    }
}

function seedLedge(lg: Ledge, frac = 0.6) {
    const f = lg.field
    for (let i = 0; i < f.cols; i++) {
        const u = i / Math.max(1, f.cols - 1)
        f.h[i] = f.cap * frac * (0.82 + 0.12 * Math.sin(u * 9.3 + lg.x0 * 0.01) + 0.06 * Math.sin(u * 23.1))
    }
    f.repose(40)
}

function ledgeCap(maxPile: number) {
    return Math.max(LEDGE_CAP_MIN, maxPile * LEDGE_CAP_RATIO)
}

function clampInt(v: number, lo: number, hi: number) {
    return v < lo ? lo : v > hi ? hi : v
}

// ─────────────────────────────────────────────────────────────────────────────
// Rendering
// ─────────────────────────────────────────────────────────────────────────────

interface Paint {
    flakeColor: string
    pileColor: string
    shadowTint: string
    opacity: number // 0–1
}

/** Soft flake sprites per layer, re-made when the flake colour changes. */
function makeSprites(color: string): HTMLCanvasElement[] {
    return LAYERS.map((L, li) => {
        const size = 32
        const c = document.createElement("canvas")
        c.width = c.height = size
        const g = c.getContext("2d")!
        const mid = size / 2
        if (li === 2) {
            // Near: soft disc with a slightly irregular edge
            g.fillStyle = color
            g.shadowColor = color
            g.shadowBlur = 3
            g.beginPath()
            const pts = 9
            for (let k = 0; k <= pts; k++) {
                const a = (k / pts) * Math.PI * 2
                const rr = 11 * (0.86 + 0.14 * Math.sin(k * 2.7 + 1.1))
                const px = mid + Math.cos(a) * rr
                const py = mid + Math.sin(a) * rr
                k === 0 ? g.moveTo(px, py) : g.lineTo(px, py)
            }
            g.closePath()
            g.fill()
        } else {
            const soft = li === 0 ? 0.25 : 0.55
            const grad = g.createRadialGradient(mid, mid, 0, mid, mid, mid)
            grad.addColorStop(0, color)
            grad.addColorStop(soft, color)
            grad.addColorStop(1, "rgba(255,255,255,0)")
            g.fillStyle = grad
            g.fillRect(0, 0, size, size)
        }
        return c
    })
}

function hexToRgba(hex: string, a: number) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
    if (!m) return hex // rgb()/rgba()/named colours pass through
    let v = m[1]
    if (v.length === 3) v = v.split("").map((ch) => ch + ch).join("")
    const n = parseInt(v, 16)
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

function withAlpha(color: string, a: number) {
    const c = color.trim()
    if (c.startsWith("#")) return hexToRgba(c, a)
    const m = /^rgba?\(([^)]+)\)$/i.exec(c)
    if (m) {
        const parts = m[1].split(",").map((p) => p.trim())
        return `rgba(${parts[0]},${parts[1]},${parts[2]},${a})`
    }
    return c
}

function pilePath(g: CanvasRenderingContext2D, h: Float32Array, x0: number, base: number, width: number) {
    g.beginPath()
    g.moveTo(x0, base)
    const n = h.length
    const step = n > 1 ? width / (n - 1) : width
    let px = x0
    let py = base - h[0]
    g.lineTo(px, py)
    for (let i = 1; i < n; i++) {
        const nx = x0 + i * step
        const ny = base - h[i]
        g.quadraticCurveTo(px, py, (px + nx) / 2, (py + ny) / 2)
        px = nx
        py = ny
    }
    g.lineTo(px, py)
    g.lineTo(x0 + width, base)
    g.closePath()
}

function topLine(g: CanvasRenderingContext2D, h: Float32Array, x0: number, base: number, width: number, dy: number) {
    g.beginPath()
    const n = h.length
    const step = n > 1 ? width / (n - 1) : width
    let px = x0
    let py = base - h[0] + dy
    g.moveTo(px, py)
    for (let i = 1; i < n; i++) {
        const nx = x0 + i * step
        const ny = base - h[i] + dy
        g.quadraticCurveTo(px, py, (px + nx) / 2, (py + ny) / 2)
        px = nx
        py = ny
    }
    g.lineTo(px, py)
}

function drawPile(g: CanvasRenderingContext2D, f: Heightfield, x0: number, base: number, width: number, p: Paint) {
    if (f.max() < 0.25) return
    const peak = f.max()
    pilePath(g, f.h, x0, base, width)
    // Soft tinted halo so the silhouette holds on white and cream pages
    g.save()
    g.shadowColor = withAlpha(p.shadowTint, 0.45)
    g.shadowBlur = 6
    g.shadowOffsetY = -1
    g.fillStyle = p.pileColor
    g.fill()
    g.restore()
    // Faint blue-grey shadow gradient pooling at the base
    const grad = g.createLinearGradient(0, base - peak, 0, base)
    grad.addColorStop(0, withAlpha(p.shadowTint, 0))
    grad.addColorStop(0.5, withAlpha(p.shadowTint, 0.16))
    grad.addColorStop(1, withAlpha(p.shadowTint, 0.45))
    g.fillStyle = grad
    g.fill()
    // A thin tinted contour so piles read on white, then a soft highlight
    g.lineJoin = "round"
    g.lineWidth = 1
    g.strokeStyle = withAlpha(p.shadowTint, 0.75)
    topLine(g, f.h, x0, base, width, 0)
    g.stroke()
    g.lineWidth = 1.5
    g.strokeStyle = "rgba(255,255,255,0.85)"
    topLine(g, f.h, x0, base, width, 1.2)
    g.stroke()
}

function renderScene(
    g: CanvasRenderingContext2D,
    sim: SnowSim,
    sprites: HTMLCanvasElement[],
    p: Paint,
    dpr: number,
    drawFlakes: boolean
) {
    const W = sim.w
    const H = sim.h
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, H)
    g.globalAlpha = p.opacity

    if (drawFlakes) {
        for (let li = 0; li < 3; li++) {
            const L = LAYERS[li]
            const spr = sprites[li]
            g.globalAlpha = p.opacity * L.alpha
            for (let i = 0; i < sim.n; i++) {
                if (sim.layer[i] !== li) continue
                const fx = sim.x[i]
                const fy = sim.y[i]
                if (fx < -8 || fx > W + 8 || fy < -8 || fy > H + 8) continue
                const r = sim.r[i] * (li === 0 ? 1.6 : li === 1 ? 1.3 : 1.45)
                if (li === 2) {
                    const a = sim.spin[i] * sim.t
                    const c = Math.cos(a) * r * 2
                    const s = Math.sin(a) * r * 2
                    g.setTransform(dpr * c / 32, dpr * s / 32, -dpr * s / 32, dpr * c / 32, dpr * fx, dpr * fy)
                    g.drawImage(spr, -16, -16)
                } else {
                    g.drawImage(spr, fx - r, fy - r, r * 2, r * 2)
                }
            }
            if (li === 2) g.setTransform(dpr, 0, 0, dpr, 0, 0)
        }
    }

    g.globalAlpha = p.opacity
    // Ground pile spans the full width
    drawPile(g, sim.ground, 0, H, (sim.ground.cols - 1) * COL, p)
    for (const lg of sim.ledges) {
        if (lg.top < -60 || lg.top > H + 60) continue
        drawPile(g, lg.field, lg.x0, lg.top, lg.x1 - lg.x0, p)
    }

    // Sparkle: brief, low-alpha white ticks
    if (sim.glints.length) {
        g.strokeStyle = "#ffffff"
        g.lineWidth = 1
        for (const gl of sim.glints) {
            const field = gl.ledge < 0 ? sim.ground : sim.ledges[gl.ledge]?.field
            if (!field) continue
            const x0 = gl.ledge < 0 ? 0 : sim.ledges[gl.ledge].x0
            const base = gl.ledge < 0 ? H : sim.ledges[gl.ledge].top
            const span = gl.ledge < 0 ? (sim.ground.cols - 1) * COL : sim.ledges[gl.ledge].x1 - x0
            const gx = x0 + (gl.col / Math.max(1, field.cols - 1)) * span
            const gy = base - field.h[gl.col] + 2
            const a = Math.sin(gl.life * Math.PI) * 0.7
            g.globalAlpha = p.opacity * a
            const s = 2.5
            g.beginPath()
            g.moveTo(gx - s, gy)
            g.lineTo(gx + s, gy)
            g.moveTo(gx, gy - s)
            g.lineTo(gx, gy + s)
            g.stroke()
        }
    }
    g.globalAlpha = 1
}

// ─────────────────────────────────────────────────────────────────────────────
// Ledge scanning (best-effort by design — never throws)
// ─────────────────────────────────────────────────────────────────────────────

/** Snow kept per element across re-scans, so piles survive elements scrolling away. */
const ledgeMemory: WeakMap<Element, Float32Array> = new WeakMap()

// Ledge targeting is READ-ONLY: Snowdrift only measures matched elements
// (getBoundingClientRect / getComputedStyle position). It never writes to them,
// adds classes or listeners, or changes their styles.

/** Matches `selector` inside `root` only. Invalid selectors match nothing. */
function safeQuery(selector: string, root: ParentNode): Element[] {
    const sel = (selector || "").trim()
    if (!sel) return []
    try {
        return Array.from(root.querySelectorAll(sel))
    } catch {
        return [] // invalid selector → ground only
    }
}

/**
 * The frame Snowdrift sits in: the nearest ancestor of `host` that holds more
 * than just Snowdrift (Framer wraps a code component in its own containers).
 */
function containingFrame(host: Element): Element {
    let node: Element = host
    for (let depth = 0; depth < 6 && node.parentElement && node.parentElement !== document.body; depth++) {
        node = node.parentElement
        if (node.childElementCount > 1) return node
    }
    return node.parentElement && node.parentElement !== document.body ? node.parentElement : node
}

/**
 * Where ledge targets are searched for. Never the whole document: the search
 * starts from Snowdrift's own position in the page.
 * - Empty "Search inside": the frame Snowdrift sits in (both modes).
 * - A selector: the nearest ANCESTOR of Snowdrift that matches it (to widen the
 *   search to, e.g., the page's top frame), else a match inside Snowdrift's own
 *   frame (to narrow it to, e.g., the Hero). No match → no ledges.
 */
function ledgeRoot(scope: string, host: Element): ParentNode | null {
    const frame = containingFrame(host)
    const sel = (scope || "").trim()
    if (!sel) return frame
    try {
        return host.closest(sel) ?? frame.querySelector(sel)
    } catch {
        return null // invalid selector → ground only
    }
}

function isFixedLike(el: Element): "fixed" | "sticky" | null {
    let node: Element | null = el
    let depth = 0
    while (node && node !== document.body && depth < 12) {
        const pos = getComputedStyle(node).position
        if (pos === "fixed") return "fixed"
        if (pos === "sticky") return "sticky"
        node = node.parentElement
        depth++
    }
    return null
}

interface LedgeSource {
    el: Element
    /** fixed: viewport coords stay put; sticky: re-measure every frame; doc: document coords. */
    kind: "fixed" | "sticky" | "doc"
    /** Document-space (doc) or viewport-space (fixed/sticky) left/right/top. */
    x0: number
    x1: number
    top: number
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

type Mode = "overlay" | "section"
type Melt = "still" | "slow" | "thaw" | "fast"

interface SnowdriftProps {
    mode: Mode
    intensity: number
    flakeSize: number
    fallSpeed: number
    sway: number
    wind: number
    gustiness: number
    accumulation: boolean
    accumulateOn: string
    ledgeScope: string
    maxPile: number
    melt: Melt
    sparkle: boolean
    flakeColor: string
    pileColor: string
    shadowTint: string
    opacity: number
    zIndex: number
    startSnow: number
    style?: React.CSSProperties
}

const DEFAULTS: SnowdriftProps = {
    mode: "overlay",
    intensity: 55,
    flakeSize: 1,
    fallSpeed: 1,
    sway: 50,
    wind: 10,
    gustiness: 35,
    accumulation: true,
    accumulateOn: "",
    ledgeScope: "",
    maxPile: 36,
    melt: "slow",
    sparkle: true,
    flakeColor: "#FFFFFF",
    pileColor: "#F5F9FF",
    shadowTint: "#8FA6C4",
    opacity: 95,
    zIndex: 999,
    startSnow: 0,
}

/** The props the simulation reads. */
type SettingsProps = Pick<SnowdriftProps, "intensity" | "flakeSize" | "fallSpeed" | "sway" | "wind" | "gustiness" | "accumulation" | "maxPile" | "melt" | "sparkle">

function toSettings(p: SettingsProps): SnowSettings {
    return {
        intensity: clamp(p.intensity, 0, 100),
        flakeSize: clamp(p.flakeSize, 0.5, 2),
        fallSpeed: clamp(p.fallSpeed, 0.5, 2),
        sway: clamp(p.sway, 0, 100),
        wind: clamp(p.wind, -100, 100),
        gustiness: clamp(p.gustiness, 0, 100),
        accumulation: !!p.accumulation,
        maxPile: Math.max(1, p.maxPile),
        meltRate: MELT_PRESETS[p.melt] ?? MELT_PRESETS.slow,
        sparkle: !!p.sparkle,
    }
}

function clamp(v: number, lo: number, hi: number) {
    const n = Number.isFinite(v) ? v : lo
    return n < lo ? lo : n > hi ? hi : n
}

function usePrefersReducedMotion() {
    const [reduced, setReduced] = React.useState(false)
    React.useEffect(() => {
        if (typeof window === "undefined" || !window.matchMedia) return
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
        const update = () => setReduced(mq.matches)
        update()
        mq.addEventListener?.("change", update)
        return () => mq.removeEventListener?.("change", update)
    }, [])
    return reduced
}

/** The running engine. `sync` is wired once the loop exists. */
interface SnowEngine {
    sim: SnowSim
    sprites: HTMLCanvasElement[]
    spriteColor: string
    sources: LedgeSource[]
    dpr: number
    requestRender: () => void
    /** Starts or stops the loop to match visibility, calm mode and mode. */
    sync?: () => void
}

/** Options a QA harness sets on `window.__SNOWDRIFT_QA__` before mount. Never set on real sites. */
interface SnowdriftQAOptions {
    /** Drive the simulation by hand (`step`) instead of the animation loop. */
    manual?: boolean
    /** Fixed random seed for reproducible runs. */
    seed?: number
}

/** One instance's test handle, pushed to `window.__snowdrift` only when QA options are present. */
interface SnowdriftQAHandle {
    sim: SnowSim
    host: HTMLDivElement
    canvas: HTMLCanvasElement
    step: (dt: number) => void
    render: () => void
    scanLedges: () => void
    isRunning: () => boolean
    ledgeSources: () => LedgeSource[]
    workTimes: () => number[] | null
}

/** Internals exposed to the harness for unit-style checks. */
interface SnowdriftQALib {
    SnowSim: typeof SnowSim
    Heightfield: typeof Heightfield
    LAYERS: typeof LAYERS
    MELT_PRESETS: typeof MELT_PRESETS
    REPOSE: typeof REPOSE
    COL: typeof COL
    HARD_CAP: typeof HARD_CAP
    safeQuery: typeof safeQuery
    gustNoise: typeof gustNoise
    resample: typeof resample
}

/** The window additions above, typed. Only present while a QA harness is running. */
interface SnowdriftQAWindow extends Window {
    __SNOWDRIFT_QA__?: SnowdriftQAOptions
    __snowdrift?: SnowdriftQAHandle[]
    __snowdriftLib?: SnowdriftQALib
}

/**
 * The still drawing shown wherever Framer renders statically (editor canvas,
 * thumbnails, exports, the server render). Plain SVG from the props: a fixed,
 * seeded scatter of flakes and, with Accumulation on, a drift along the bottom.
 * No effects, timers or DOM reads, so it renders identically every time.
 */
function StaticSnow(p: SnowdriftProps) {
    const rand = mulberry32(7)
    const count = Math.round(clamp(p.intensity, 0, 100) * 0.6)
    const size = clamp(p.flakeSize, 0.5, 2)
    const flakes = Array.from({ length: count }, () => ({
        x: rand() * 100,
        y: rand() * 82,
        r: (0.8 + rand() * 1.8) * size,
        a: 0.45 + rand() * 0.55,
    }))
    const pileH = p.accumulation ? Math.max(8, Math.min(160, p.maxPile) * Math.max(0.5, clamp(p.startSnow, 0, 100) / 100)) : 0
    // A gentle, seeded drift outline in a 100×10 box stretched to the pile height
    let d = "M0,10 L0,5"
    for (let x = 0; x <= 100; x += 10) d += ` Q${x + 5},${(2 + rand() * 4).toFixed(2)} ${x + 10},${(3.5 + rand() * 2.5).toFixed(2)}`
    d += " L110,10 Z"
    const alpha = clamp(p.opacity, 0, 100) / 100
    return (
        <div
            aria-hidden="true"
            data-snowdrift-static=""
            style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", pointerEvents: "none", opacity: alpha, ...p.style }}
        >
            <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, display: "block" }}>
                {flakes.map((f, i) => (
                    <circle key={i} cx={`${f.x.toFixed(2)}%`} cy={`${f.y.toFixed(2)}%`} r={f.r.toFixed(2)} fill={p.flakeColor} fillOpacity={f.a.toFixed(2)} />
                ))}
            </svg>
            {pileH > 0 && (
                <svg viewBox="0 0 100 10" preserveAspectRatio="none" width="100%" height={pileH} style={{ position: "absolute", left: 0, bottom: 0, display: "block" }}>
                    <path d={d} fill={p.pileColor} stroke={withAlpha(p.shadowTint, 0.6)} strokeWidth={0.25} vectorEffect="non-scaling-stroke" />
                </svg>
            )}
        </div>
    )
}

/**
 * Realistic, accumulating snowfall. Purely decorative: the canvas is
 * aria-hidden, never takes pointer events, and carries no content. Visitors
 * who ask for reduced motion always get a still, calm scene: settled snow, no
 * falling flakes, no animation loop. There is no setting that overrides this.
 * In static renders (editor canvas, thumbnails, exports) it draws a still SVG
 * and starts no loop, timer or page scan.
 *
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight any
 * @framerIntrinsicWidth 600
 * @framerIntrinsicHeight 400
 */
export default function Snowdrift(incoming: Partial<SnowdriftProps>) {
    const props = { ...DEFAULTS, ...incoming } as SnowdriftProps
    // Static renders (editor canvas, thumbnails, exports, server render) get a
    // still drawing: no animation loop, no timers, no ledge scanning.
    const isStatic = useIsStaticRenderer()
    const isCanvas = RenderTarget.current() === RenderTarget.canvas
    // Outside a live page an overlay previews inside its own box.
    const overlay = props.mode === "overlay" && !isStatic && !isCanvas
    // Visitors who ask for reduced motion always get the calm, still scene.
    const calm = usePrefersReducedMotion()

    const hostRef = React.useRef<HTMLDivElement>(null)
    const canvasRef = React.useRef<HTMLCanvasElement>(null)
    const [mounted, setMounted] = React.useState(false)
    React.useEffect(() => setMounted(true), [])

    // Latest props for the loop without restarting it
    const live = React.useRef({ props, calm, overlay })
    live.current = { props, calm, overlay }

    const engine = React.useRef<SnowEngine | null>(null)

    // Settings changes flow into the running sim. Memoized on the exact props
    // they read, so the effect runs only when one of them changes.
    const { intensity, flakeSize, fallSpeed, sway, wind, gustiness, accumulation, maxPile, melt, sparkle } = props
    const settings = React.useMemo(
        () => toSettings({ intensity, flakeSize, fallSpeed, sway, wind, gustiness, accumulation, maxPile, melt, sparkle }),
        [intensity, flakeSize, fallSpeed, sway, wind, gustiness, accumulation, maxPile, melt, sparkle]
    )
    const settingsRef = React.useRef(settings)
    settingsRef.current = settings
    React.useEffect(() => {
        engine.current?.sim.applySettings(settings)
        engine.current?.requestRender()
    }, [settings])

    React.useEffect(() => {
        if (isStatic) return
        const canvas = canvasRef.current
        const host = hostRef.current
        if (!canvas || !host) return
        const g = canvas.getContext("2d")
        if (!g) return

        const qaWindow = window as SnowdriftQAWindow
        const qa = qaWindow.__SNOWDRIFT_QA__
        const sim = new SnowSim(1, 1, settingsRef.current, qa?.seed ?? Date.now())
        const eng: SnowEngine = {
            sim,
            sprites: makeSprites(live.current.props.flakeColor),
            spriteColor: live.current.props.flakeColor,
            sources: [],
            dpr: 1,
            requestRender: () => {},
        }
        engine.current = eng

        let raf = 0
        let last = 0
        let running = false
        let visible = true // IntersectionObserver (section mode)
        let disposed = false
        let calmSeeded = false

        const area = () => {
            if (live.current.overlay) return { left: 0, top: 0, w: window.innerWidth, h: window.innerHeight, scale: 1 }
            // Layout size (offsetWidth/Height) ignores CSS transforms such as the
            // Framer editor's canvas zoom; `scale` maps screen px back to layout px.
            const r = host.getBoundingClientRect()
            const w = host.offsetWidth || r.width
            const h = host.offsetHeight || r.height
            const scale = w > 0 && r.width > 0 ? r.width / w : 1
            return { left: r.left, top: r.top, w, h, scale }
        }

        const sizeCanvas = () => {
            const a = area()
            const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1)
            eng.dpr = dpr
            const cw = Math.max(1, Math.round(a.w * dpr))
            const ch = Math.max(1, Math.round(a.h * dpr))
            if (canvas.width !== cw) canvas.width = cw
            if (canvas.height !== ch) canvas.height = ch
            if (Math.abs(sim.w - a.w) > 0.5 || Math.abs(sim.h - a.h) > 0.5) sim.resize(a.w, a.h)
        }

        // ── Ledges ─────────────────────────────────────────────────────────
        const scanLedges = () => {
            const p = live.current.props
            const root = p.accumulation && p.accumulateOn.trim() ? ledgeRoot(p.ledgeScope, host) : null
            const els = root ? safeQuery(p.accumulateOn, root) : []
            const a = area()
            const sources: LedgeSource[] = []
            const vh = window.innerHeight
            for (const el of els) {
                if (sources.length >= LEDGE_MAX) break
                if (el === canvas || host.contains(el) || el.contains(canvas)) continue
                const r = el.getBoundingClientRect()
                if (r.width / a.scale < LEDGE_MIN_WIDTH || r.height <= 0) continue
                const kind = isFixedLike(el)
                if (live.current.overlay) {
                    // Keep ledges within a viewport-height margin; others are off-screen
                    if (r.bottom < -vh || r.top > vh * 2) continue
                    const x0 = Math.max(0, r.left)
                    const x1 = Math.min(a.w, r.right)
                    if (x1 - x0 < LEDGE_MIN_WIDTH) continue
                    if (kind) sources.push({ el, kind, x0, x1, top: r.top })
                    else sources.push({ el, kind: "doc", x0, x1, top: r.top + window.scrollY })
                } else {
                    // Section: only elements inside the box, in box coordinates
                    const x0 = Math.max(0, (r.left - a.left) / a.scale)
                    const x1 = Math.min(a.w, (r.right - a.left) / a.scale)
                    const top = (r.top - a.top) / a.scale
                    if (x1 - x0 < LEDGE_MIN_WIDTH || top < 0 || top > a.h) continue
                    sources.push({ el, kind: kind === "sticky" ? "sticky" : "doc", x0, x1, top })
                }
            }
            eng.sources = sources
            // Rebuild ledge fields, keeping (and resampling) each element's snow
            const cap = ledgeCap(sim.s.maxPile)
            for (const lg of sim.ledges) if (lg.el) ledgeMemory.set(lg.el, lg.field.h)
            sim.ledges = sources.map((src) => {
                const cols = Math.max(2, Math.ceil((src.x1 - src.x0) / COL) + 1)
                const field = new Heightfield(cols, cap, true)
                const prev = ledgeMemory.get(src.el)
                if (prev) field.h = resample(prev, cols)
                else if (live.current.calm || live.current.props.startSnow > 0) {
                    const frac = Math.max(live.current.calm ? 0.6 : 0, (clamp(live.current.props.startSnow, 0, 100) / 100) * 1.35)
                    seedLedge({ el: src.el, x0: src.x0, x1: src.x1, top: src.top, field }, Math.min(1, frac))
                }
                return { el: src.el, x0: src.x0, x1: src.x1, top: src.top, field }
            })
            positionLedges()
        }

        /** Map ledge sources to snow-area coordinates for this frame. */
        const positionLedges = () => {
            const ov = live.current.overlay
            const a = ov ? null : area()
            const sy = window.scrollY
            for (let i = 0; i < sim.ledges.length; i++) {
                const src = eng.sources[i]
                const lg = sim.ledges[i]
                if (!src) continue
                if (src.kind === "sticky") {
                    const r = src.el.getBoundingClientRect()
                    lg.top = ov || !a ? r.top : (r.top - a.top) / a.scale
                } else if (ov) {
                    lg.top = src.kind === "fixed" ? src.top : src.top - sy
                } else {
                    lg.top = src.top
                }
            }
        }

        // ── Loop ───────────────────────────────────────────────────────────
        const paint = () => ({
            flakeColor: live.current.props.flakeColor,
            pileColor: live.current.props.pileColor,
            shadowTint: live.current.props.shadowTint,
            opacity: clamp(live.current.props.opacity, 0, 100) / 100,
        })

        const render = () => {
            const p = live.current.props
            if (eng.spriteColor !== p.flakeColor) {
                eng.sprites = makeSprites(p.flakeColor)
                eng.spriteColor = p.flakeColor
            }
            positionLedges()
            renderScene(g, sim, eng.sprites, paint(), eng.dpr, !live.current.calm)
        }

        const qaWork: number[] | null = qa ? [] : null
        const frame = (now: number) => {
            raf = 0
            if (!running) return
            const t0 = qaWork ? performance.now() : 0
            const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
            last = now
            sim.step(dt, { flakes: true })
            render()
            if (qaWork) {
                qaWork.push(performance.now() - t0)
                if (qaWork.length > 2000) qaWork.shift()
            }
            raf = requestAnimationFrame(frame)
        }

        const shouldRun = () =>
            !disposed && !document.hidden && !live.current.calm && (live.current.overlay || visible)

        const start = () => {
            if (qa?.manual) return
            if (running || !shouldRun()) return
            running = true
            last = 0 // never integrate the paused interval (no pile jump on return)
            raf = requestAnimationFrame(frame)
        }
        const stop = () => {
            running = false
            if (raf) cancelAnimationFrame(raf)
            raf = 0
        }
        const sync = () => (shouldRun() ? start() : stop())

        // Calm scene renders on demand only
        let renderQueued = 0
        eng.requestRender = () => {
            if (running || renderQueued) return
            renderQueued = requestAnimationFrame(() => {
                renderQueued = 0
                if (live.current.calm && !calmSeeded) {
                    sim.seedCalm(Math.max(0.45, startFrac()))
                    calmSeeded = true
                }
                render()
            })
        }

        // ── Events ─────────────────────────────────────────────────────────
        let resizeTimer: ReturnType<typeof setTimeout> | undefined
        const onResize = () => {
            clearTimeout(resizeTimer)
            resizeTimer = setTimeout(() => {
                sizeCanvas() // resamples piles, never resets them
                scanLedges()
                eng.requestRender()
            }, 120)
        }
        let scrollTimer: ReturnType<typeof setTimeout> | undefined
        const onScroll = () => {
            if (!running) eng.requestRender()
            clearTimeout(scrollTimer)
            scrollTimer = setTimeout(scanLedges, 160)
        }
        const onVisibility = () => sync()

        sizeCanvas()
        scanLedges()
        const startFrac = () => clamp(live.current.props.startSnow, 0, 100) / 100
        if (!live.current.calm && startFrac() > 0) sim.seedCalm(startFrac())
        const rescan = setInterval(() => {
            if (!document.hidden) scanLedges()
        }, RESCAN_MS)

        window.addEventListener("resize", onResize)
        window.addEventListener("scroll", onScroll, { passive: true })
        document.addEventListener("visibilitychange", onVisibility)
        let ro: ResizeObserver | null = null
        if (!live.current.overlay && typeof ResizeObserver !== "undefined") {
            ro = new ResizeObserver(onResize)
            ro.observe(host)
        }
        let io: IntersectionObserver | null = null
        if (!live.current.overlay && typeof IntersectionObserver !== "undefined") {
            io = new IntersectionObserver((entries) => {
                visible = entries.some((e) => e.isIntersecting)
                sync()
            })
            io.observe(host)
        }

        // QA hook — only when a harness asks for it
        if (qa) {
            qaWindow.__snowdriftLib = { SnowSim, Heightfield, LAYERS, MELT_PRESETS, REPOSE, COL, HARD_CAP, safeQuery, gustNoise, resample }
            const list = (qaWindow.__snowdrift = qaWindow.__snowdrift || [])
            list.push({
                sim,
                host,
                canvas,
                step: (dt: number) => sim.step(dt, { flakes: !live.current.calm }),
                render,
                scanLedges,
                isRunning: () => running,
                ledgeSources: () => eng.sources,
                workTimes: () => qaWork,
            })
        }

        sync()
        if (live.current.calm) eng.requestRender()

        const unsub = () => {
            disposed = true
            stop()
            if (renderQueued) cancelAnimationFrame(renderQueued)
            clearInterval(rescan)
            clearTimeout(resizeTimer)
            clearTimeout(scrollTimer)
            window.removeEventListener("resize", onResize)
            window.removeEventListener("scroll", onScroll)
            document.removeEventListener("visibilitychange", onVisibility)
            ro?.disconnect()
            io?.disconnect()
            for (const lg of sim.ledges) if (lg.el) ledgeMemory.set(lg.el, lg.field.h)
            engine.current = null
        }
        eng.sync = sync
        return unsub
        // Mode (and, for Overlay, the portal mounting) changes the geometry model: rebuild the engine.
    }, [isStatic, overlay, overlay && mounted])

    // Calm/full toggles and selector edits apply without a rebuild
    React.useEffect(() => {
        const eng = engine.current
        if (!eng) return
        eng.sync?.()
        eng.requestRender()
    }, [calm, props.accumulateOn, props.ledgeScope, props.accumulation])

    const canvasStyle: React.CSSProperties = overlay
        ? {
              position: "fixed",
              inset: 0,
              width: "100vw",
              height: "100vh",
              pointerEvents: "none",
              zIndex: props.zIndex,
              display: "block",
          }
        : {
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              pointerEvents: "none",
              display: "block",
          }

    if (isStatic) return <StaticSnow {...props} />

    const canvasEl = (
        <canvas ref={canvasRef} aria-hidden="true" data-snowdrift="" style={canvasStyle} />
    )

    return (
        <div
            ref={hostRef}
            style={{
                position: "relative",
                width: "100%",
                height: "100%",
                overflow: overlay ? "visible" : "hidden",
                pointerEvents: "none",
                ...props.style,
            }}
        >
            {overlay ? (mounted && typeof document !== "undefined" ? createPortal(canvasEl, document.body) : null) : canvasEl}
        </div>
    )
}

Snowdrift.displayName = "Snowdrift"

addPropertyControls(Snowdrift, {
    mode: {
        type: ControlType.Enum,
        title: "Mode",
        options: ["overlay", "section"],
        optionTitles: ["Overlay", "Section"],
        displaySegmentedControl: true,
        defaultValue: DEFAULTS.mode,
        description: "Overlay snows over the whole page; Section inside this frame. Decorative only: hidden from screen readers, never blocks clicks.",
    },
    intensity: { type: ControlType.Number, title: "Intensity", min: 0, max: 100, step: 1, unit: "%", defaultValue: DEFAULTS.intensity },
    flakeSize: { type: ControlType.Number, title: "Flake size", min: 0.5, max: 2, step: 0.05, unit: "×", defaultValue: DEFAULTS.flakeSize },
    fallSpeed: { type: ControlType.Number, title: "Fall speed", min: 0.5, max: 2, step: 0.05, unit: "×", defaultValue: DEFAULTS.fallSpeed },
    sway: { type: ControlType.Number, title: "Sway", min: 0, max: 100, step: 1, defaultValue: DEFAULTS.sway },
    wind: {
        type: ControlType.Number,
        title: "Wind",
        min: -100,
        max: 100,
        step: 1,
        defaultValue: DEFAULTS.wind,
        description: "Negative blows left, positive blows right.",
    },
    gustiness: { type: ControlType.Number, title: "Gustiness", min: 0, max: 100, step: 1, defaultValue: DEFAULTS.gustiness },
    accumulation: { type: ControlType.Boolean, title: "Accumulation", defaultValue: DEFAULTS.accumulation, enabledTitle: "On", disabledTitle: "Off" },
    accumulateOn: {
        type: ControlType.String,
        title: "Accumulate on",
        placeholder: '[data-framer-name="Nav"]',
        defaultValue: DEFAULTS.accumulateOn,
        description: "Optional CSS selector. Snow caps the tops of matching elements in the area set by Search inside. Read-only: they're measured, never changed.",
        hidden: (p: SnowdriftProps) => !p.accumulation,
    },
    ledgeScope: {
        type: ControlType.String,
        title: "Search inside",
        placeholder: '[data-framer-name="Hero"]',
        defaultValue: DEFAULTS.ledgeScope,
        description: "Where to look, starting from Snowdrift itself. Empty: the frame Snowdrift sits in. A selector: the nearest parent frame that matches (e.g. the page frame), or a matching frame inside Snowdrift's own frame. Never the whole document.",
        hidden: (p: SnowdriftProps) => !p.accumulation || !p.accumulateOn,
    },
    maxPile: { type: ControlType.Number, title: "Max pile height", min: 4, max: 160, step: 1, unit: "px", defaultValue: DEFAULTS.maxPile, hidden: (p: SnowdriftProps) => !p.accumulation },
    melt: {
        type: ControlType.Enum,
        title: "Melt rate",
        options: ["still", "slow", "thaw", "fast"],
        optionTitles: ["Still", "Slow", "Thaw", "Fast thaw"],
        defaultValue: DEFAULTS.melt,
        hidden: (p: SnowdriftProps) => !p.accumulation,
    },
    sparkle: { type: ControlType.Boolean, title: "Sparkle", defaultValue: DEFAULTS.sparkle, enabledTitle: "On", disabledTitle: "Off" },
    flakeColor: { type: ControlType.Color, title: "Flake colour", defaultValue: DEFAULTS.flakeColor },
    pileColor: { type: ControlType.Color, title: "Pile colour", defaultValue: DEFAULTS.pileColor },
    shadowTint: { type: ControlType.Color, title: "Shadow tint", defaultValue: DEFAULTS.shadowTint },
    opacity: { type: ControlType.Number, title: "Opacity", min: 0, max: 100, step: 1, unit: "%", defaultValue: DEFAULTS.opacity },
    zIndex: {
        type: ControlType.Number,
        title: "Z-index",
        min: 0,
        max: 100000,
        step: 1,
        displayStepper: true,
        defaultValue: DEFAULTS.zIndex,
        hidden: (p: SnowdriftProps) => p.mode !== "overlay",
    },
    startSnow: {
        type: ControlType.Number,
        title: "Start with snow",
        min: 0,
        max: 100,
        step: 1,
        unit: "%",
        defaultValue: DEFAULTS.startSnow,
        description: "Snow already on the ground when the page opens, as a share of Max pile height.",
        hidden: (p: SnowdriftProps) => !p.accumulation,
    },
})
