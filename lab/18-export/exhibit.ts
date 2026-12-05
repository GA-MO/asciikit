import { join } from "node:path";
import type { Exhibit, ExhibitCard } from "../core/exhibit.ts";
import { cellWidth, LOOKS, MONO } from "../core/frame.ts";
import { FORMAT_IDS, FORMATS, parseMeasured, type FormatId } from "./formats.ts";

const SAMPLES = join(import.meta.dir, "samples");
const src = (id: FormatId) => `18-export/samples/${FORMATS[id].file}`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const kb = (bytes: number) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`);
const ms = (x: number) => (x < 10 ? `${x.toFixed(2)} ms` : x < 1000 ? `${Math.round(x)} ms` : `${(x / 1000).toFixed(1)} s`);

const xtermGrey = (code: number) => {
  const g = (8 + (code - 232) * 10).toString(16).padStart(2, "0");
  return `#${g}${g}${g}`;
};

function textPre(text: string, cols: number, colour: (body: string) => string): string {
  const look = LOOKS.spaced;
  return `<pre style="margin:0;font-family:${esc(MONO).replace(/"/g, "'")};font-size:calc(100cqi / ${(cols * cellWidth("spaced")).toFixed(3)});letter-spacing:${look.spacing}em;line-height:${look.line};white-space:pre;color:#c8c8c8">${colour(text)}</pre>`;
}

function ansiToHtml(ansi: string): string {
  let out = "", open = false;
  for (const part of ansi.split(/(\x1b\[[0-9;]*m)/)) {
    const m = /^\x1b\[([0-9;]*)m$/.exec(part);
    if (!m) {
      out += esc(part);
      continue;
    }
    if (open) out += "</span>";
    open = false;
    const fg = /^38;5;(\d+)$/.exec(m[1]!);
    if (fg) {
      out += `<span style="color:${xtermGrey(Number(fg[1]))}">`;
      open = true;
    }
  }
  return open ? `${out}</span>` : out;
}

const media: Record<FormatId, (cols: number) => Promise<string>> = {
  txt: async (cols) => textPre((await Bun.file(join(SAMPLES, FORMATS.txt.file)).text()).trimEnd(), cols, esc),
  ansi: async (cols) => textPre((await Bun.file(join(SAMPLES, FORMATS.ansi.file)).text()).trimEnd(), cols, ansiToHtml),
  html: async () => `<iframe src="${src("html")}" title="Standalone HTML export" loading="lazy"></iframe>`,
  svg: async () => `<img src="${src("svg")}" alt="SVG export of the torus" loading="lazy">`,
  "png-browser": async () => `<img src="${src("png-browser")}" alt="PNG export from the browser" loading="lazy">`,
  "png-bitmap": async () => `<img src="${src("png-bitmap")}" alt="PNG export from the bitmap font" loading="lazy">`,
  gif: async () => `<img src="${src("gif")}" alt="Animated GIF export" loading="lazy">`,
  webm: async () => `<video src="${src("webm")}" muted loop playsinline autoplay></video>`,
  mp4: async () => `<video src="${src("mp4")}" muted loop playsinline autoplay></video>`,
};

export const exhibit: Exhibit = {
  id: "18-export",
  title: "Export formats",
  verdict:
    "Text, ANSI, HTML, SVG, the bitmap PNG and the GIF are pure TypeScript and take well under half a second. The browser PNG and the WebM need Chrome and cost a launch. MP4 needs ffmpeg and is skipped without it.",
  cards: async (): Promise<ExhibitCard[]> => {
    const file = Bun.file(join(SAMPLES, "measured.json"));
    if (!(await file.exists())) throw new Error("lab/18-export/samples/measured.json is missing. Run bun lab/18-export/run.ts first");
    const measured = parseMeasured(await file.text());
    const cards: ExhibitCard[] = [];
    for (const id of FORMAT_IDS) {
      const row = measured.formats[id];
      if (!row) continue;
      cards.push({ label: FORMATS[id].label, caption: `${kb(row.bytes)} · ${ms(row.msMin)}`, html: await media[id](measured.cols), scene: "torus" });
    }
    return cards;
  },
};
