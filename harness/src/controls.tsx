// Controls page: window.mount(props) renders an isolated Snowdrift instance and
// resolves to its QA handle index. Used by gate 12 (every control is wired).
import * as React from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import Snowdrift from "../../component/Snowdrift"

const w = window as any
w.Snowdrift = Snowdrift
w.mount = (props: any, opts: { scale?: number } = {}) => {
    const holder = document.createElement("div")
    holder.style.cssText = "position:relative;width:480px;height:320px;margin:8px;display:inline-block;background:#1d3557"
    // Simulates the Framer editor's canvas zoom (a CSS transform on an ancestor)
    if (opts.scale) holder.style.transform = `scale(${opts.scale})`, (holder.style.transformOrigin = "0 0")
    const ledge = document.createElement("div")
    ledge.className = "card"
    ledge.style.cssText = "position:absolute;left:60px;top:150px;width:300px;height:60px;background:rgba(255,255,255,.1)"
    holder.appendChild(ledge)
    const mountPoint = document.createElement("div")
    mountPoint.style.cssText = "position:absolute;inset:0"
    holder.appendChild(mountPoint)
    document.body.appendChild(holder)
    const before = (w.__snowdrift || []).length
    const root = createRoot(mountPoint)
    flushSync(() => root.render(<Snowdrift mode="section" {...props} />))
    return new Promise((resolve) => {
        const check = () => ((w.__snowdrift || []).length > before ? resolve(before) : requestAnimationFrame(check))
        check()
    })
}
