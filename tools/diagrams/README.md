# Diagram tools

Every diagram on the site is an Excalidraw scene: `diagrams/<name>.excalidraw` is the source, and
`public/diagrams/<name>.svg` is the rendered file the pages use. Each SVG also embeds its scene, so
it can be dragged back into excalidraw.com.

The scenes use the same element format and the same `exportToSvg` renderer as the
[excalidraw-mcp](https://github.com/excalidraw/excalidraw-mcp) app. That server only draws inside a chat
window; it does not write files. To add or change a diagram:

1. Draw it with excalidraw-mcp (`create_view`) or at excalidraw.com, and save the scene as `diagrams/<name>.excalidraw`.
2. Add `{ "title": ..., "desc": ... }` for it to `diagrams/meta.json`. These become the SVG's accessible name.
3. `cd tools/diagrams && npm install && npm run render -- <name>` (or without a name to redo all).
4. Use it with `<Figure src="/diagrams/<name>.svg" ... />`. A diagram of something not built must use `kind="proposed"` and dashed strokes.

Needs Google Chrome (`CHROME=/path/to/chrome` if it is not at the macOS default). Dependencies live here, not in the site's `package.json`.

House style: 860px wide canvas, background `#1e1e2e`, strokes in the existing Catppuccin colours, labels 12px or larger,
dashed outline for anything proposed. The first 34 diagrams were converted from the earlier hand-written SVGs.
