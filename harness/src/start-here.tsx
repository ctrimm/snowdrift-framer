// Start Here page (AGENT_INSTRUCTIONS §4), built in the harness.
import * as React from "react"
import { createRoot } from "react-dom/client"

const CONTROLS: [string, string][] = [
    ["Mode", "Overlay snows over the whole page from a fixed, pointer-transparent canvas; Section snows inside its own frame."],
    ["Intensity", "How much snow is falling, from a first dusting (low) to a whiteout (100)."],
    ["Flake size", "Scales every flake, 0.5× to 2×."],
    ["Fall speed", "How fast flakes fall, 0.5× to 2×."],
    ["Sway", "How much flakes drift side to side as they fall."],
    ["Wind", "Steady wind, −100 (blows left) to +100 (blows right)."],
    ["Gustiness", "How much the wind picks up and dies down over time."],
    ["Accumulation", "Whether snow settles at all. Off means falling snow only."],
    ["Accumulate on", "Optional CSS selector; matching elements collect snow on their top edges."],
    ["Max pile height", "How deep the ground pile can get, in pixels. Ledges hold about a third of this."],
    ["Melt rate", "Still (never melts), Slow, Thaw, or Fast thaw."],
    ["Start with snow", "Snow already on the ground when the page opens, as a share of Max pile height."],
    ["Sparkle", "Brief glints on the piles."],
    ["Flake colour", "Colour of falling flakes. On white or cream pages, pick a pale blue-grey so flakes show."],
    ["Pile colour", "Colour of settled snow."],
    ["Shadow tint", "The blue-grey shading and contour that make piles read on light pages."],
    ["Opacity", "Overall strength of the whole effect."],
    ["Z-index", "Overlay stacking order. Default 999: above page content, below your own modals if they use more."],
    ["Reduced motion", "Calm scene (default): visitors who ask for less motion see snow already fallen, none falling. Owner's full effect: everyone sees the same thing."],
]

const MORE: [string, string][] = [
    ["Turnaround", "before & after gallery component ($18)"],
    ["Groundsmith", "landscaping scenes & elements for Framer ($29)"],
    ["Porthole", "60 image masks & matching frames ($12)"],
    ["Waymark", "free link-in-bio template, ten styles"],
]

const code: React.CSSProperties = { fontFamily: "ui-monospace, Menlo, monospace", fontSize: 14, background: "#eef2f7", padding: "2px 6px", borderRadius: 6 }

function H2({ children }: { children: React.ReactNode }) {
    return <h2 style={{ fontSize: 24, margin: "48px 0 12px" }}>{children}</h2>
}

function StartHere() {
    return (
        <main style={{ maxWidth: 760, margin: "0 auto", padding: "56px 24px 96px", fontFamily: "'Inter', system-ui, sans-serif", color: "#14213a", lineHeight: 1.6 }}>
            <p style={{ margin: 0, color: "#5a6b85" }}>Snowdrift · Start here</p>
            <h1 style={{ fontSize: 44, margin: "6px 0 8px", letterSpacing: "-0.02em" }}>Realistic snow that piles up</h1>
            <p style={{ fontSize: 18, color: "#3b4b66" }}>Everything you need to add Snowdrift to a Framer site, in five minutes.</p>

            <H2>Adding Snowdrift</H2>
            <ol>
                <li>Drag the Snowdrift component onto your page (Insert → your component, or paste from the Marketplace).</li>
                <li>For whole-site snow, keep Mode on <strong>Overlay</strong>. The component's own box can be any size; the snow covers the viewport.</li>
                <li>Publish or preview — the editor shows a preview inside the box so it never covers your canvas.</li>
            </ol>

            <H2>Overlay vs Section</H2>
            <p><strong>Overlay</strong> is fixed to the viewport, above your page content and pointer-transparent, so every link and button still works. The ground is the bottom of the screen. Put it on each page you want snow on (or once in a layout template).</p>
            <p><strong>Section</strong> fills its own frame — a snow globe inside a hero, a card, or a banner. The ground is the bottom of the frame, and ledges only form on elements inside it.</p>

            <H2>Every control, in one line</H2>
            <dl style={{ margin: 0 }}>
                {CONTROLS.map(([k, v]) => (
                    <div key={k} style={{ display: "grid", gridTemplateColumns: "170px 1fr", gap: 12, padding: "8px 0", borderBottom: "1px solid #e3e8f0" }}>
                        <dt style={{ fontWeight: 600 }}>{k}</dt>
                        <dd style={{ margin: 0 }}>{v}</dd>
                    </div>
                ))}
            </dl>

            <H2>Snow on your own elements</H2>
            <p>Type a CSS selector into <strong>Accumulate on</strong> and Snowdrift reads the top edge of each matching element and lets snow settle there. It is best-effort by design: it re-checks the page on resize, when scrolling settles, and every two seconds; it uses up to 40 elements at a time and skips anything narrower than 24 px. A selector that matches nothing (or isn't valid) simply means snow on the ground only.</p>
            <ul>
                <li><span style={code}>[data-framer-name="Nav"]</span> — the layer you named “Nav” in Framer.</li>
                <li><span style={code}>[data-framer-name="Nav"], [data-framer-name="Card"]</span> — several layer names at once, separated by commas.</li>
                <li><span style={code}>header</span> — every header element on the page.</li>
                <li><span style={code}>.card</span> — anything with the class <em>card</em> (useful in embeds and custom code).</li>
            </ul>
            <p><strong>Finding a layer’s name:</strong> it’s the name in Framer’s Layers panel. Published Framer pages carry it as <span style={code}>data-framer-name</span>. Rename a layer to something simple (like <em>Nav</em>) and use that exact name, including capitals.</p>

            <H2>Performance</H2>
            <p>One canvas, one animation loop, pixel ratio capped at 2, and the flake count scales with the area it covers. It pauses whenever the tab is hidden, and Section instances also pause when scrolled off-screen. It was tested against a 20 ms frame budget (95th percentile) at the default settings. Several Section instances on one page are fine; if a page feels heavy, lower Intensity first.</p>

            <H2>Reduced motion</H2>
            <p>Visitors whose system asks for reduced motion get a calm, still scene by default — snow already fallen, none falling, no sparkle. Set <strong>Reduced motion</strong> to “Owner's full effect” only if you are sure.</p>

            <H2>A seasonal note</H2>
            <p>In January, turn Intensity down rather than off — a light snowfall over settled drifts keeps the season going without shouting. Turn it off with the thaw.</p>

            <H2>More from Ignite Bright</H2>
            <ul>
                {MORE.map(([name, desc]) => (
                    <li key={name}>
                        <strong>{name}</strong> — {desc}. <span style={{ color: "#8a6d1f" }}>[Live URL to be supplied]</span>
                    </li>
                ))}
            </ul>
        </main>
    )
}

document.body.style.margin = "0"
createRoot(document.getElementById("root")!).render(<StartHere />)
