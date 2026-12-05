import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { hybridMatcher } from "../02-shape/method.ts";
import { frames } from "../11-animation/frames.ts";
import { canonicalField } from "../canonical.ts";
import { chromeEval } from "../core/chrome.ts";
import { gridFor } from "../core/frame.ts";
import { browserPath, machineName, run } from "../core/platform.ts";
import { sceneById } from "../scenes.ts";
import { mp4ViaFfmpeg, pngViaBrowser, pixelSize, toAnsi, toGif, toHtml, toPlainText, toPng, toSvg, webmViaBrowser } from "./export.ts";
import { gifFrameCount } from "./gif.ts";
import { FORMATS, FORMAT_IDS, isFormatId, parseMeasured, type FormatId, type Measured, type Row } from "./formats.ts";

const SAMPLES = join(import.meta.dir, "samples"), OUT = join(import.meta.dir, "out");
mkdirSync(SAMPLES, { recursive: true });
mkdirSync(OUT, { recursive: true });

const FPS = 12, WIDTH = 1024;
const scene = sceneById("torus"), grid = gridFor("spaced", 64);
const art = (await hybridMatcher())(await canonicalField(scene, grid));
const { arts } = await frames(scene, grid);
const loadBefore = loadavg().map((x) => +x.toFixed(2));

const makers: Record<FormatId, () => Promise<Uint8Array | string | null>> = {
  txt: async () => toPlainText(art),
  ansi: async () => toAnsi(art),
  html: async () => toHtml(art, "asciikit torus"),
  svg: async () => toSvg(art),
  "png-browser": () => pngViaBrowser(art, WIDTH),
  "png-bitmap": async () => toPng(art, 2),
  gif: async () => toGif(arts, FPS, 2),
  webm: () => webmViaBrowser(arts, FPS, WIDTH),
  mp4: async () => {
    const r = await mp4ViaFfmpeg(arts, FPS, 2);
    if (r.made) return r.bytes;
    console.error(r.reason);
    return null;
  },
};

async function measure(id: FormatId): Promise<Row | null> {
  const f = FORMATS[id], make = makers[id];
  let out = await make();
  if (out === null) return null;
  for (let i = 1; i < f.warmups; i++) await make();
  const times: number[] = [];
  for (let i = 0; i < f.runs; i++) {
    Bun.gc(true);
    const t0 = performance.now();
    out = await make();
    times.push(performance.now() - t0);
  }
  if (out === null) return null;
  times.sort((a, b) => a - b);
  const path = join(SAMPLES, f.file);
  await Bun.write(path, out);
  return { bytes: statSync(path).size, msMin: +times[0]!.toFixed(2), msMedian: +times[times.length >> 1]!.toFixed(2), runs: f.runs, warmups: f.warmups, check: "" };
}

const rows: Partial<Record<FormatId, Row>> = {};
const skipped: string[] = [];
const only = process.argv.slice(2);
const bad = only.filter((a) => !isFormatId(a));
if (bad.length) throw new Error(`unknown format ${bad.join(", ")}. Formats: ${FORMAT_IDS.join(", ")}`);
for (const id of FORMAT_IDS) {
  if (only.length && !only.includes(id)) continue;
  const row = await measure(id);
  if (row) rows[id] = row;
  else skipped.push(id);
  process.stderr.write(`${id} `);
}

const url = (id: FormatId) => pathToFileURL(join(SAMPLES, FORMATS[id].file)).href;
const MIME: Partial<Record<FormatId, string>> = { svg: "image/svg+xml", "png-browser": "image/png", "png-bitmap": "image/png", gif: "image/gif" };

const IMAGE_CHECK = `const im = new Image(); im.src = 'data:' + TYPE + ';base64,' + B64; await im.decode();
    const cv = document.createElement('canvas'); cv.width = im.naturalWidth; cv.height = im.naturalHeight; const g = cv.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, cv.width, cv.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 60) lit++;
    const out = { size: im.naturalWidth + '×' + im.naturalHeight, 'lit pixels': (100 * lit / (d.length / 4)).toFixed(1) + '%' };
    if (TYPE === 'image/gif') { const dec = new ImageDecoder({ data: Uint8Array.from(atob(B64), (c) => c.charCodeAt(0)), type: TYPE }); await dec.tracks.ready; await dec.completed; out.frames = dec.tracks.selectedTrack.frameCount; }
    return out;`;
const VIDEO_CHECK = `const v = document.createElement('video'); v.muted = true; v.preload = 'auto';
    await new Promise((ok, bad) => { v.onloadedmetadata = ok; v.onerror = () => bad(new Error('cannot play: ' + (v.error && v.error.message))); v.src = U; });
    const header = Number.isFinite(v.duration);
    if (!header) await new Promise((ok) => { v.ondurationchange = () => Number.isFinite(v.duration) && ok(); v.currentTime = 1e6; });
    return { size: v.videoWidth + '×' + v.videoHeight, duration: v.duration.toFixed(3) + ' s', 'duration in header': header };`;

async function opened(name: string, check: string, vars: Record<string, string>): Promise<string> {
  const head = Object.entries(vars).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};`).join("");
  try {
    const v: unknown = JSON.parse(await chromeEval(`export-check-${name}`, head + check, 10000));
    return typeof v === "object" && v !== null ? Object.entries(v).map(([k, x]) => `${k} ${String(x)}`).join(", ") : "no answer";
  } catch (e) {
    return `FAILED to open: ${String(e).slice(0, 200)}`;
  }
}
const b64 = async (path: string) => Buffer.from(await Bun.file(path).arrayBuffer()).toString("base64");
const imageCheck = async (path: string, type: string) => opened(type.split("/")[1]!, IMAGE_CHECK, { U: "", TYPE: type, B64: await b64(path) });

async function screenshot(id: FormatId): Promise<string> {
  const { w, h } = pixelSize(art, WIDTH), shot = join(OUT, `${id}-shot.png`);
  await run([browserPath(), "--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${w},${h}`, `--screenshot=${shot}`, url(id)], `${id} screenshot`);
  return `opened as a page, screenshot out/${id}-shot.png: ${await imageCheck(shot, "image/png")}`;
}

const text = toPlainText(art);
if (rows.txt) rows.txt.check = `${text.trimEnd().split("\n").length} lines, widest ${Math.max(...text.split("\n").map((l) => l.length))} characters`;
if (rows.ansi) rows.ansi.check = toAnsi(art).replace(/\x1b\[[0-9;]*m/g, "") === text ? "same text as txt once colour codes are removed" : "TEXT DIFFERS from txt";
if (rows.html) rows.html.check = await screenshot("html");
for (const id of ["svg", "png-browser", "png-bitmap", "gif"] as const) {
  const row = rows[id];
  if (row) row.check = `Chrome: ${await imageCheck(join(SAMPLES, FORMATS[id].file), MIME[id]!)}`;
}
if (rows.svg) rows.svg.check += `; ${await screenshot("svg")}`;
if (rows.gif) {
  const g = gifFrameCount(new Uint8Array(await Bun.file(join(SAMPLES, FORMATS.gif.file)).arrayBuffer()));
  rows.gif.check = `own parser: ${g.frames} frames ${g.w}×${g.h}; ${rows.gif.check}`;
}
for (const id of ["webm", "mp4"] as const) {
  const row = rows[id];
  if (row) row.check = `Chrome: ${await opened(id, VIDEO_CHECK, { U: url(id) })}`;
}
const ffprobe = Bun.which("ffprobe");
for (const id of ["webm", "mp4"] as const) {
  const row = rows[id];
  if (row && ffprobe) row.check += `; ffprobe: ${(await run([ffprobe, "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=codec_name,nb_read_frames", "-of", "csv=p=0", join(SAMPLES, FORMATS[id].file)], "ffprobe")).trim().replace(",", ", ")} frames`;
}

async function browserLaunchMs(): Promise<number | null> {
  if (!rows["png-browser"] && !rows.webm) return null;
  const times: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    await run([browserPath(), "--headless=new", "--disable-gpu", "--window-size=1024,718", `--screenshot=${join(OUT, "blank.png")}`, "about:blank"], "blank page screenshot");
    times.push(performance.now() - t0);
  }
  return Math.round(Math.min(...times));
}

const loadAfter = loadavg().map((x) => +x.toFixed(2));
const measured: Measured = {
  machine: machineName(),
  date: new Date().toISOString().slice(0, 10),
  loadavgBefore: loadBefore,
  loadavgAfter: loadAfter,
  input: `torus, hybrid mapper on the canonical field, ${art.cols}×${art.rows}; animation ${arts.length} frames at ${FPS} fps`,
  cols: art.cols,
  browserLaunchMs: await browserLaunchMs(),
  skipped,
  formats: rows,
};
const target = only.length ? join(OUT, "measured-partial.json") : join(SAMPLES, "measured.json");
await Bun.write(target, JSON.stringify(measured, null, 1) + "\n");
parseMeasured(await Bun.file(target).text());

if (!only.length) {
  const readme = join(import.meta.dir, "README.md"), doc = await Bun.file(readme).text();
  const kb = (b: number) => (b < 10240 ? `${(b / 1024).toFixed(1)} KB` : `${Math.round(b / 1024)} KB`);
  const t = (x: number) => (x < 10 ? `${x.toFixed(2)} ms` : x < 1000 ? `${Math.round(x)} ms` : `${(x / 1000).toFixed(2)} s`);
  const table = [
    "| format | file | size | export, best | median | opened and checked |",
    "|---|---|---:|---:|---:|---|",
    ...FORMAT_IDS.flatMap((id) => {
      const r = rows[id];
      return r ? [`| ${FORMATS[id].label} | \`samples/${FORMATS[id].file}\` | ${kb(r.bytes)} | ${t(r.msMin)} | ${t(r.msMedian)} | ${r.check.replace(/\|/g, "/")} |`] : [`| ${FORMATS[id].label} | skipped | | | | ${skipped.includes(id) ? "tool missing" : ""} |`];
    }),
  ].join("\n");
  const how = `Measured by \`bun lab/18-export/run.ts\` on ${measured.date}: ${measured.input}. Each format is timed with \`performance.now()\` around the export call after warm-up calls (${FORMAT_IDS.map((id) => `${id} ${FORMATS[id].runs} run${FORMATS[id].runs > 1 ? "s" : ""} after ${FORMATS[id].warmups}`).join(", ")}). Size is the file on disk. ${measured.machine}. Load average (\`os.loadavg()\`, 1/5/15 min) was ${loadBefore.join(" / ")} before and ${loadAfter.join(" / ")} after, so the machine was ${loadBefore[0]! > 4 ? "busy and the times are slower than on a quiet machine" : "quiet"}. A bare headless Chrome launch that screenshots a blank page takes ${measured.browserLaunchMs ?? "?"} ms on its own (best of 3).`;
  const next = doc.replace(/<!-- formats -->[\s\S]*<!-- \/formats -->/, `<!-- formats -->\n${table}\n\n${how}\n<!-- /formats -->`);
  if (next === doc && !doc.includes(table)) throw new Error("README.md has no <!-- formats --> markers to fill");
  await Bun.write(readme, next);
}

for (const f of readdirSync(SAMPLES)) if (f !== "measured.json" && !Object.values(FORMATS).some((x) => x.file === f)) rmSync(join(SAMPLES, f));
const total = readdirSync(SAMPLES).reduce((s, f) => s + statSync(join(SAMPLES, f)).size, 0);
console.log(`\n${Object.entries(rows).map(([id, r]) => `${id.padEnd(12)} ${String(r.bytes).padStart(8)} B  min ${r.msMin} ms  median ${r.msMedian} ms  ${r.check}`).join("\n")}`);
console.log(`browser launch alone ${measured.browserLaunchMs ?? "not measured"} ms; samples total ${(total / 1024).toFixed(0)} KB; load average ${loadBefore.join(" ")} before, ${loadAfter.join(" ")} after; wrote ${target}`);
