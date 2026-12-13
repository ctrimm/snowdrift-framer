// Captures marketplace gallery images from the working component in the harness.
//   node build.mjs && node gallery.mjs
// Writes marketplace/00-cover.png, 01-accumulation.png, 02-presets.png, 03-thaw.png,
// 05-start-here.png and demo.gif. (04-controls is the Framer properties panel and
// must be captured in Framer.)
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { execFileSync } from "node:child_process"
import path from "node:path"
import fs from "node:fs"
import os from "node:os"
import { serve } from "./serve.mjs"

const { chromium } = createRequire(import.meta.url)("playwright")
const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, "..", "marketplace")
const { srv, url } = await serve(path.join(here, "dist"))
const browser = await chromium.launch()

async function demoPage(viewport = { width: 1600, height: 1000 }) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    await page.goto(`${url}/demo.html?qa=1&manual=1&seed=7`)
    await page.waitForFunction(() => (window.__snowdrift || []).length >= 5)
    await page.waitForTimeout(300)
    return { ctx, page }
}
const stepAll = (page, seconds, fps = 30) =>
    page.evaluate(
        ({ seconds, fps }) => {
            for (const i of window.__snowdrift) i.scanLedges()
            for (let k = 0; k < seconds * fps; k++) for (const i of window.__snowdrift) i.step(1 / fps)
            for (const i of window.__snowdrift) i.render()
        },
        { seconds, fps }
    )

// 00 cover + 01 accumulation: the overlay over the evening scene
{
    const { ctx, page } = await demoPage()
    await stepAll(page, 40)
    await page.screenshot({ path: path.join(out, "00-cover.png") })
    await stepAll(page, 140)
    await page.screenshot({ path: path.join(out, "01-accumulation.png") })
    // 02 presets + 03 thaw
    await page.evaluate(() => document.getElementById("presets").scrollIntoView())
    await page.waitForTimeout(300)
    await stepAll(page, 1) // re-render overlay at the new scroll
    await page.screenshot({ path: path.join(out, "02-presets.png") })
    const thaw = page.locator("figure").nth(3)
    await thaw.screenshot({ path: path.join(out, "03-thaw.png") })
    await ctx.close()
}

// 05 start here
{
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
    const page = await ctx.newPage()
    await page.goto(`${url}/start-here.html`)
    await page.screenshot({ path: path.join(out, "05-start-here.png") })
    await ctx.close()
}

// demo.gif: 20 simulated seconds of accumulation, 10 fps
{
    const { ctx, page } = await demoPage({ width: 960, height: 600 })
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "snowgif-"))
    await stepAll(page, 30)
    for (let f = 0; f < 200; f++) {
        await stepAll(page, 0.1)
        await page.screenshot({ path: path.join(tmp, `f${String(f).padStart(3, "0")}.png`) })
    }
    await ctx.close()
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "10", "-i", path.join(tmp, "f%03d.png"), "-vf", "fps=10,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer", path.join(out, "demo.gif")])
    fs.rmSync(tmp, { recursive: true })
}

await browser.close()
srv.close()
console.log("Gallery written to marketplace/")
