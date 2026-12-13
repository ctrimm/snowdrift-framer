// Minimal stand-in for the `framer` module so the component runs outside Framer.
// Only what Snowdrift imports: addPropertyControls, ControlType, RenderTarget, useIsStaticRenderer.
export const ControlType = {
    Boolean: "boolean",
    Number: "number",
    String: "string",
    Color: "color",
    Enum: "enum",
} as const

export function addPropertyControls(component: any, controls: Record<string, any>) {
    component.propertyControls = controls
}

export const RenderTarget = {
    canvas: "CANVAS",
    preview: "PREVIEW",
    export: "EXPORT",
    thumbnail: "THUMBNAIL",
    current: () => ((globalThis as any).__RENDER_TARGET__ as string) || "PREVIEW",
}

/** Static renders: the editor canvas, exports and thumbnails (set via `__RENDER_TARGET__`). */
export function useIsStaticRenderer(): boolean {
    const t = RenderTarget.current()
    return t === RenderTarget.canvas || t === RenderTarget.export || t === RenderTarget.thumbnail
}
