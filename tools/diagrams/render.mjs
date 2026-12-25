// usage: npm run render [-- name ...]   (no names = every diagrams/*.excalidraw)
// Needs Google Chrome; set CHROME=/path/to/chrome if it is not at the macOS default.
import esbuild from "esbuild";
import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const names = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.readdirSync(path.join(repo, "diagrams")).filter((f) => f.endsWith(".excalidraw")).map((f) => f.replace(".excalidraw", ""));

const bundle = (await esbuild.build({ entryPoints: [path.join(here, "entry.js")], bundle: true, write: false, minify: true,
  define: { "process.env.NODE_ENV": '"production"', "process.env.IS_PREACT": '"false"' }, logLevel: "error" })).outputFiles[0].contents;

const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".css": "text/css", ".excalidraw": "application/json" };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split("?")[0]);
  if (url === "/bundle.js") return res.writeHead(200, { "content-type": types[".js"] }).end(bundle);
  const file = url.startsWith("/diagrams/") ? path.join(repo, url) : path.join(here, url === "/" ? "render.html" : url);
  if (!file.startsWith(repo) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" }).end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const browser = await puppeteer.launch({ executablePath: chrome, headless: "new", args: ["--disable-gpu"] });
let failed = 0;
for (const name of names) {
  const page = await browser.newPage();
  try {
    await page.goto(`http://127.0.0.1:${port}/render.html?name=${name}`);
    await page.waitForFunction(() => document.title === "done" || document.getElementById("out").textContent.startsWith("ERR"), { timeout: 60000 });
    const svg = await page.$eval("#out", (e) => e.textContent);
    if (!svg.startsWith("<svg") || !svg.includes("data:font")) throw new Error(svg.slice(0, 200));
    fs.writeFileSync(path.join(repo, "public/diagrams", `${name}.svg`), svg);
    console.log("rendered", name);
  } catch (e) { failed++; console.error("FAILED", name, e.message); }
  await page.close();
}
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
