// Demo page, built in the harness to the AGENT_INSTRUCTIONS §4 spec:
// winter evening scene, Overlay snow capping the nav and cards, then four
// labelled Section presets. Copy is taken from MARKETPLACE_LISTING.md.
import * as React from "react"
import { createRoot } from "react-dom/client"
import Snowdrift from "../../component/Snowdrift"

export const PRESETS = {
    Dusting: { intensity: 22, flakeSize: 0.8, fallSpeed: 0.8, wind: 6, gustiness: 15, maxPile: 12, melt: "slow" },
    "Steady snow": { intensity: 55, wind: 15, gustiness: 35, maxPile: 36, melt: "slow" },
    Blizzard: { intensity: 100, flakeSize: 1.1, fallSpeed: 1.7, sway: 30, wind: 85, gustiness: 80, maxPile: 70, melt: "still" },
    Thaw: { intensity: 10, maxPile: 50, melt: "thaw", startSnow: 90 },
} as const

const NAV_AND_CARDS = '[data-framer-name="Nav"], [data-framer-name="Card"]'

const ink = "#e8eef7"
const muted = "rgba(232,238,247,0.72)"
const panel = "rgba(13,27,51,0.72)"
const line = "rgba(232,238,247,0.16)"

function Cabin() {
    // A flat-roofed cabin built from page shapes. The roof slab is a ledge target ("Card").
    return (
        <div aria-hidden="true" style={{ position: "relative", width: 300, height: 190, margin: "0 auto" }}>
            <div style={{ position: "absolute", right: 64, top: 0, width: 22, height: 40, background: "#4a3326", borderRadius: "2px 2px 0 0" }} />
            <div data-framer-name="Card" style={{ position: "absolute", left: 0, right: 0, top: 36, height: 22, borderRadius: 4, background: "#5a3b2a", boxShadow: "0 6px 12px rgba(0,0,0,.25)" }} />
            <div style={{ position: "absolute", left: 24, right: 24, top: 58, bottom: 0, background: "linear-gradient(#7a5238, #6b4630)" }} />
            {[0, 1, 2, 3, 4, 5, 6].map((k) => (
                <div key={k} style={{ position: "absolute", left: 24, right: 24, top: 74 + k * 17, height: 1, background: "rgba(0,0,0,.18)" }} />
            ))}
            <div style={{ position: "absolute", left: 56, top: 86, width: 52, height: 40, background: "#ffd58a", boxShadow: "0 0 28px 8px rgba(255,200,120,.45)", borderRadius: 3 }} />
            <div style={{ position: "absolute", left: 80, top: 86, width: 3, height: 40, background: "#7a5238" }} />
            <div style={{ position: "absolute", right: 58, top: 96, width: 40, bottom: 0, background: "#3d281c", borderRadius: "3px 3px 0 0" }} />
        </div>
    )
}

function Card({ title, body }: { title: string; body: string }) {
    return (
        <div data-framer-name="Card" style={{ flex: 1, minWidth: 220, padding: 24, borderRadius: 16, background: panel, border: `1px solid ${line}` }}>
            <h3 style={{ margin: "0 0 8px", fontSize: 18 }}>{title}</h3>
            <p style={{ margin: 0, color: muted, lineHeight: 1.55, fontSize: 15 }}>{body}</p>
        </div>
    )
}

function Preset({ name, props, note }: { name: keyof typeof PRESETS; props: any; note: string }) {
    return (
        <figure style={{ margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ position: "relative", height: 260, borderRadius: 16, overflow: "hidden", background: "linear-gradient(#10223f, #24446b)", border: `1px solid ${line}` }}>
                <Snowdrift mode="section" {...props} />
            </div>
            <figcaption>
                <strong style={{ fontSize: 16 }}>{name}</strong>
                <div style={{ color: muted, fontSize: 14, marginTop: 2 }}>{note}</div>
            </figcaption>
        </figure>
    )
}

function Demo() {
    return (
        <div style={{ minHeight: "100vh", color: ink, fontFamily: "'Inter', system-ui, sans-serif", background: "linear-gradient(180deg, #08142a 0%, #112a4c 45%, #1c3d66 100%)" }}>
            <Snowdrift mode="overlay" intensity={55} accumulateOn={NAV_AND_CARDS} maxPile={34} />
            <div style={{ maxWidth: 1080, margin: "0 auto", padding: "28px 24px 96px" }}>
                <nav data-framer-name="Nav" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 22px", borderRadius: 14, background: panel, border: `1px solid ${line}` }}>
                    <strong style={{ letterSpacing: "0.02em" }}>Snowdrift</strong>
                    <span style={{ display: "flex", gap: 22, color: muted, fontSize: 15 }}>
                        <a href="#presets" style={{ color: "inherit" }}>Presets</a>
                        <a href="./start-here.html" style={{ color: "inherit" }}>Start here</a>
                    </span>
                </nav>

                <header style={{ textAlign: "center", padding: "88px 0 48px" }}>
                    <h1 style={{ fontSize: 56, lineHeight: 1.05, margin: "0 0 18px", letterSpacing: "-0.02em" }}>Every snow widget falls. Snowdrift stays.</h1>
                    <p style={{ fontSize: 19, color: muted, maxWidth: 640, margin: "0 auto", lineHeight: 1.55 }}>
                        Snowfall with physics: flakes drift down in three depths, the wind picks up and dies down like real weather — and when the snow lands, it lands.
                    </p>
                </header>

                <Cabin />

                <div style={{ display: "flex", gap: 20, marginTop: 56, flexWrap: "wrap" }}>
                    <Card title="It piles up" body="Snow gathers along the bottom of the page, drifts against the edges, sparkles, and melts when the thaw comes." />
                    <Card title="On your own elements" body="Point it at your nav, cards, or buttons with a simple selector and it caps those too — best effort, re-checked as the page moves." />
                    <Card title="A good citizen" body="One canvas, pointer-transparent, pauses when the tab is hidden, capped pixel ratio, and a frame budget it was tested against." />
                </div>

                <section id="presets" style={{ marginTop: 120 }}>
                    <h2 style={{ fontSize: 32, margin: "0 0 8px" }}>Weather you can dial in</h2>
                    <p style={{ color: muted, margin: "0 0 28px", fontSize: 16 }}>Four Section-mode instances — a snow globe inside any frame.</p>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 20 }}>
                        <Preset name="Dusting" props={PRESETS.Dusting} note="First dusting: light, slow, barely settling." />
                        <Preset name="Steady snow" props={PRESETS["Steady snow"]} note="The default weather, piling up steadily." />
                        <Preset name="Blizzard" props={PRESETS.Blizzard} note="Whiteout: strong gusts and deep drifts." />
                        <Preset name="Thaw" props={PRESETS.Thaw} note="Melt cranked up — watch the pile shrink." />
                    </div>
                </section>
            </div>
        </div>
    )
}

document.body.style.margin = "0"
createRoot(document.getElementById("root")!).render(<Demo />)
