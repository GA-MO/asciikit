import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { browserPath, LAB, run } from "../core/platform.ts";
import { exhibit as live } from "./exhibit.ts";
import { exhibit as hero } from "../15-hero/exhibit.ts";

const OUT = join(import.meta.dir, "out");
mkdirSync(OUT, { recursive: true });
const cards = [...(await live.cards()), ...(await hero.cards())];
const html = `<!doctype html><meta charset="utf-8"><base href="${pathToFileURL(LAB).href}/"><style>
body{margin:0;background:#151515;display:grid;grid-template-columns:repeat(3,1fr);gap:12px;padding:12px}
.frame{container-type:inline-size;aspect-ratio:1.425;display:grid;place-items:center;padding:6%;background:#1c1c1c}
.frame>*{width:100%;border:0;display:block;aspect-ratio:1.425;height:auto}
</style>${cards.map((c) => `<div class="frame">${c.html.replace(' loading="lazy"', "")}</div>`).join("")}`;
const page = join(OUT, "file-check.html");
await Bun.write(page, html);
const png = join(OUT, "file-check.png");
await run([browserPath(), "--headless=new", "--hide-scrollbars", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required", "--virtual-time-budget=6000", "--window-size=1500,1500", `--screenshot=${png}`, pathToFileURL(page).href], "headless screenshot of the exhibit cards from file://");
console.log(`opened ${cards.length} cards from ${pathToFileURL(page).href}; look at ${png}`);
