import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { MONO } from "../core/frame.ts";
import { rasterize, signedDistance, svgUrl } from "../core/raster.ts";
import { bundle } from "../14-webgl/build-page.ts";
import { FIELD_H, FIELD_W, GL_SCENES, GL_SCENE_IDS, SD_RANGE, type FlatFields, type FlatId } from "../14-webgl/gl-scenes.ts";
import { gridAspect } from "../14-webgl/renderer.ts";
import { sceneById } from "../scenes.ts";
import { ANIMS, ANIM_IDS } from "./anims.ts";
import { LOOK, TONE_PARAMS, sceneParams } from "./map.ts";
import { rigsOf } from "./rig.ts";
import { FIELD_HEX, TONE_SPEC, type ToneKey } from "./spec.ts";

const COLS = 120;

async function flatField(id: FlatId) {
  const scene = sceneById(id);
  if (scene.kind !== "flat") throw new Error(`scene ${id} is not a flat scene`);
  const r = (await rasterize([{ key: `${id}-mask`, src: svgUrl(scene.drawing), fit: "fill" }], FIELD_W, FIELD_H)).get(`${id}-mask`);
  if (!r) throw new Error(`no raster for ${id}`);
  const sd = signedDistance(r);
  const bytes = Uint8Array.from(sd, (d) => Math.round(Math.min(1, Math.max(0, (d + SD_RANGE) / (2 * SD_RANGE))) * 255));
  return { w: FIELD_W, h: FIELD_H, tilt: scene.tilt, depth: scene.depth, data: Buffer.from(deflateSync(bytes, { level: 9 })).toString("base64") };
}

const chips = (name: string, legend: string, items: [string, string][]) =>
  `<fieldset><legend>${legend}</legend><div class="chips">${items.map(([v, label]) => `<label><input type="radio" name="${name}" value="${v}">${label}</label>`).join("")}</div></fieldset>`;

const slider = (key: ToneKey) =>
  `<div class="slider"><div class="row"><label for="${key}">${TONE_SPEC[key].label}</label><output for="${key}"></output></div><input type="range" id="${key}" name="${key}"></div>`;

const css = `
:root{color-scheme:dark;--bg:#151515;--field:${FIELD_HEX.dark};--line:#2a2a2a;--line-2:#3a3a3a;--text:#e9e9e9;--muted:#8c8c8c;--faint:#5e5e5e;--chip:#e9e9e9;--chip-text:#111}
:root[data-theme=light]{color-scheme:light;--bg:#ebe7de;--field:${FIELD_HEX.light};--line:#d9d3c7;--line-2:#c4bdaf;--text:#1f1e1b;--muted:#6b665c;--faint:#9a9488;--chip:#1f1e1b;--chip-text:#f4f1ea}
*{box-sizing:border-box}
html{background:var(--bg);color:var(--text);font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Helvetica Neue",sans-serif;-webkit-font-smoothing:antialiased;transition:background-color .32s ease,color .32s ease}
body{margin:0;min-height:100svh;display:grid;place-items:center}
.lab{width:min(100%,1320px);display:grid;grid-template-columns:minmax(0,1fr) 288px;gap:24px;align-items:center;padding:24px}
.stage{margin:0;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--field);transition:background-color .32s ease,border-color .32s ease}
canvas{display:block;width:100%;height:auto;aspect-ratio:${gridAspect(COLS).toFixed(5)}}
form{display:grid;gap:20px;align-content:start}
h1{margin:0;font-size:15px;font-weight:600;letter-spacing:-.01em}
.about{margin:4px 0 0;color:var(--muted);font-size:13px;min-height:3em}
fieldset{margin:0;padding:0;border:0;min-width:0}
legend,.row label{padding:0;margin:0 0 8px;font-size:12px;font-weight:500;color:var(--muted)}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chips label{position:relative;cursor:pointer;padding:5px 11px;border-radius:999px;border:1px solid var(--line);color:var(--muted);font-size:13px;line-height:20px;transition:background-color .15s,color .15s,border-color .15s}
.chips label:hover{color:var(--text);border-color:var(--line-2)}
.chips input{position:absolute;opacity:0;pointer-events:none}
.chips label:has(input:checked){background:var(--chip);color:var(--chip-text);border-color:var(--chip)}
.chips label:has(input:focus-visible){outline:2px solid var(--text);outline-offset:2px}
.slider{display:grid;gap:2px}
.row{display:flex;justify-content:space-between;align-items:baseline}
.row label{margin:0}
output{font:12px ${MONO};color:var(--text);font-variant-numeric:tabular-nums;min-width:8ch;text-align:right}
input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:28px;margin:0;background:transparent;cursor:pointer}
input[type=range]::-webkit-slider-runnable-track{height:2px;border-radius:2px;background:var(--line-2)}
input[type=range]::-moz-range-track{height:2px;border-radius:2px;background:var(--line-2)}
input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-7px;border-radius:50%;background:var(--text);border:0;transition:transform .15s}
input[type=range]::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:var(--text);border:0}
input[type=range]:active::-webkit-slider-thumb{transform:scale(1.15)}
input[type=range]:focus{outline:none}
input[type=range]:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 3px var(--bg),0 0 0 5px var(--text)}
input[type=range]:focus-visible::-moz-range-thumb{box-shadow:0 0 0 3px var(--bg),0 0 0 5px var(--text)}
.hint{margin:0;color:var(--faint);font-size:12px}
@media (hover:none){.hint{display:none}}
.error{position:fixed;inset:auto 24px 24px;margin:0;max-width:60ch;color:var(--text);font:13px/1.5 ${MONO}}
@media (max-width:860px){.lab{grid-template-columns:1fr;gap:20px;padding:16px;align-items:start}body{place-items:start center}}
@media (prefers-reduced-motion:reduce){html,.stage,.chips label{transition:none}}`;

const rigs = rigsOf((scene) => {
  const p = sceneParams(scene, "motion");
  if (p.ambient !== TONE_PARAMS.ambient) throw new Error(`13-hillclimb's direction changes the ambient light for ${scene}; the WebGL page adds the ambient slider to a fixed base, update lab/19-tone/renderer.ts`);
  return p;
});
const fields: FlatFields = { logo: await flatField("logo"), word: await flatField("word") };
const js = await bundle(join(import.meta.dir, "page.ts"));
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>asciikit · light and tone</title><link rel="icon" href="data:,"><style>${css}</style>
<main class="lab">
<figure class="stage"><canvas role="img" aria-label="A 3D scene drawn in shaded ASCII characters"></canvas></figure>
<form aria-label="Light controls">
<div><h1>Light and tone</h1><p class="about" id="about" aria-live="polite"></p></div>
${chips("anim", "Light", ANIM_IDS.map((id) => [id, ANIMS[id].label]))}
${(["key", "ambient", "exposure", "contrast", "gamma"] as const).map(slider).join("\n")}
${chips("bg", "Background", [["auto", "Auto"], ["dark", "Dark"], ["light", "Light"]])}
${chips("scene", "Scene", GL_SCENE_IDS.map((id) => [id, GL_SCENES[id].title.replace(" + line", "")]))}
<p class="hint">Double-click a slider to reset it.</p>
</form>
</main>
<script type="application/json" id="look">${JSON.stringify(LOOK)}</script>
<script type="application/json" id="rigs">${JSON.stringify(rigs)}</script>
<script type="application/json" id="fields">${JSON.stringify(fields)}</script>
<script>${js}</script></html>
`;
await Bun.write(join(import.meta.dir, "index.html"), html);
console.log(`wrote lab/19-tone/index.html (${(html.length / 1024).toFixed(0)} KB)`);
