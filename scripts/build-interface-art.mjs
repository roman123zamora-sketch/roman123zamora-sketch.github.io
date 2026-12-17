import { readFile, writeFile } from "node:fs/promises";
import { lineIcon } from "../ui/icon-art.js";

// The static shell gets the same glyphs as the in-app controls without a
// client render step. Use --check to detect stale generated markup.
const path = new URL("../index.html", import.meta.url);
const before = await readFile(path, "utf8");
let html = before;
for (const name of ["profile", "chess", "rankings", "learn", "tools"]) {
  const link = new RegExp('(<a href="#' + name + '">)<svg[\\s\\S]*?</svg>(<span>)');
  if (!link.test(html)) throw new Error("Missing tab markup: " + name);
  html = html.replace(link, (_, start, end) => start + lineIcon(name) + end);
}
const settings = /(<button id="settings"[^>]*>\s*)<svg[\s\S]*?<\/svg>/;
if (!settings.test(html)) throw new Error("Missing settings icon slot");
html = html.replace(settings, (_, start) => start + lineIcon("settings"));
const close = /(<button[^>]*aria-label="Close settings"[^>]*>)[\s\S]*?(<\/button>)/;
html = html.replace(close, (_, start, end) => start + lineIcon("close") + end);
if (process.argv.includes("--check")) {
  if (html !== before) throw new Error("Stale Exalted Chess interface icons in index.html");
} else if (html !== before) await writeFile(path, html);
