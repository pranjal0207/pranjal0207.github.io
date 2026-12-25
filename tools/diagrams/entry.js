// Runs in headless Chrome: Excalidraw JSON -> SVG, using the same exportToSvg the excalidraw-mcp app uses.
import { exportToSvg } from "@excalidraw/excalidraw";
window.EXCALIDRAW_ASSET_PATH = location.origin + "/node_modules/@excalidraw/excalidraw/dist/prod/";

async function main() {
  const p = new URLSearchParams(location.search), name = p.get("name");
  const scene = await (await fetch(`/diagrams/${name}.excalidraw`)).json();
  const meta = (await (await fetch("/diagrams/meta.json")).json())[name] || { title: name, desc: "" };
  const bg = scene.appState?.viewBackgroundColor || "#1e1e2e";
  // exportEmbedScene keeps the source inside the SVG, so the SVG itself reopens in Excalidraw
  const svg = await exportToSvg({ elements: scene.elements, files: null, exportPadding: 0,
    appState: { viewBackgroundColor: bg, exportBackground: true, exportWithDarkMode: false, exportEmbedScene: true } });
  const ns = "http://www.w3.org/2000/svg";
  svg.setAttribute("role", "img"); svg.setAttribute("aria-labelledby", "t d");
  const d = document.createElementNS(ns, "desc"); d.id = "d"; d.textContent = meta.desc; svg.prepend(d);
  const t = document.createElementNS(ns, "title"); t.id = "t"; t.textContent = meta.title; svg.prepend(t);
  document.getElementById("out").textContent = svg.outerHTML;
  document.title = "done";
}
main().catch((e) => { document.getElementById("out").textContent = "ERR " + e.message; });
