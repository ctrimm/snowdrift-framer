// QA fixture page. Query params:
//   bg=night|white|cream|dark|photo   mode=overlay|section   selector=<css>
//   props=<json overrides>            sticky=1 (sticky nav)   boxw=<px> (section box width)
import * as React from "react"
import { createRoot } from "react-dom/client"
import Snowdrift from "../../component/Snowdrift"

const q = new URLSearchParams(location.search)
const bg = q.get("bg") || "night"
// target=CANVAS|EXPORT|THUMBNAIL simulates a Framer static render
if (q.get("target")) (globalThis as any).__RENDER_TARGET__ = q.get("target")
const mode = (q.get("mode") || "overlay") as "overlay" | "section"
const selector = q.get("selector") ?? ""
const extra = (() => {
    try {
        return JSON.parse(q.get("props") || "{}")
    } catch {
        return {}
    }
})()
const sticky = q.get("sticky") === "1"
const boxW = Number(q.get("boxw") || 1200)

/** A procedural "photographic" backdrop: no external assets, but photo-like texture and tone. */
function photoBackdrop(): string {
    const c = document.createElement("canvas")
    c.width = 960
    c.height = 600
    const g = c.getContext("2d")!
    const sky = g.createLinearGradient(0, 0, 0, 600)
    sky.addColorStop(0, "#6f8fb3")
    sky.addColorStop(0.55, "#c9d3dd")
    sky.addColorStop(1, "#5b4a3e")
    g.fillStyle = sky
    g.fillRect(0, 0, 960, 600)
    // Hills and a tree line
    g.fillStyle = "#3e4a3c"
    g.beginPath()
    g.moveTo(0, 420)
    for (let x = 0; x <= 960; x += 8) g.lineTo(x, 400 - 40 * Math.sin(x / 140) - 18 * Math.sin(x / 37) - (x % 24 < 12 ? 14 : 0))
    g.lineTo(960, 600)
    g.lineTo(0, 600)
    g.fill()
    // Film grain
    const img = g.getImageData(0, 0, 960, 600)
    let s = 1234567
    for (let i = 0; i < img.data.length; i += 4) {
        s = (s * 1103515245 + 12345) & 0x7fffffff
        const n = ((s >> 16) % 34) - 17
        img.data[i] += n
        img.data[i + 1] += n
        img.data[i + 2] += n
    }
    g.putImageData(img, 0, 0)
    return c.toDataURL("image/jpeg", 0.85)
}

const BACKGROUNDS: Record<string, React.CSSProperties> = {
    night: { background: "linear-gradient(#0d1b33, #1d3557 60%, #26466e)", color: "#e8eef7" },
    white: { background: "#ffffff", color: "#1a1a1a" },
    cream: { background: "#f6efe2", color: "#2b241c" },
    dark: { background: "#141414", color: "#eeeeee" },
}

function Card({ i }: { i: number }) {
    return (
        <div
            className="card"
            data-framer-name="Card"
            style={{
                flex: 1,
                minHeight: 140,
                borderRadius: 14,
                padding: 20,
                background: bg === "white" || bg === "cream" ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.08)",
                border: "1px solid rgba(127,127,127,0.25)",
            }}
        >
            <strong>Card {i}</strong>
            <p style={{ margin: "8px 0 0", opacity: 0.8 }}>
                Fixture card with <code>.card</code> and <code>data-framer-name="Card"</code>.
            </p>
            <button id={`btn-${i}`} onClick={() => ((window as any).__clicks = ((window as any).__clicks || 0) + 1)}>
                Click me
            </button>
        </div>
    )
}

function Section({ n }: { n: number }) {
    return (
        <section className="fixture-section" style={{ padding: "80px 48px" }}>
            <h2 style={{ margin: "0 0 24px", fontFamily: "system-ui" }}>Fixture section {n}</h2>
            <div style={{ display: "flex", gap: 24 }}>
                <Card i={n * 3 - 2} />
                <Card i={n * 3 - 1} />
                <Card i={n * 3} />
            </div>
        </section>
    )
}

function App() {
    const [photo] = React.useState(() => (bg === "photo" ? photoBackdrop() : ""))
    const pageStyle: React.CSSProperties =
        bg === "photo"
            ? { backgroundImage: `url(${photo})`, backgroundSize: "cover", backgroundAttachment: "fixed", color: "#fff" }
            : BACKGROUNDS[bg] || BACKGROUNDS.night
    const snow = (
        <Snowdrift
            mode={mode}
            accumulateOn={selector}
            {...extra}
            style={mode === "section" ? { position: "absolute", inset: 0 } : undefined}
        />
    )
    return (
        <div style={{ ...pageStyle, minHeight: "100vh", fontFamily: "system-ui, sans-serif", margin: 0, display: "flow-root" }}>
            <nav
                data-framer-name="Nav"
                id="nav"
                style={{
                    position: sticky ? "sticky" : "relative",
                    top: 0,
                    zIndex: 5,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "18px 48px",
                    margin: "24px 48px 0",
                    borderRadius: 14,
                    background: bg === "white" || bg === "cream" ? "#e9edf2" : "rgba(10,20,40,0.85)",
                }}
            >
                <strong>Fixture</strong>
                <span>Home · About · Contact</span>
            </nav>
            {mode === "section" ? (
                <div id="box" style={{ position: "relative", width: boxW, height: 520, margin: "40px 48px", overflow: "hidden", borderRadius: 16, outline: "1px dashed rgba(127,127,127,0.4)" }}>
                    <div style={{ position: "absolute", left: 40, right: 40, top: 200, display: "flex", gap: 24 }}>
                        <Card i={101} />
                        <Card i={102} />
                    </div>
                    {snow}
                </div>
            ) : (
                snow
            )}
            <Section n={1} />
            <Section n={2} />
            <Section n={3} />
            <div style={{ height: 1400, padding: 48 }}>
                <p id="selectable-text">This paragraph must stay selectable under full overlay snow.</p>
            </div>
        </div>
    )
}

document.body.style.margin = "0"
createRoot(document.getElementById("root")!).render(<App />)
