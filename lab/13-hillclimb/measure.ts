import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromeEval } from "../core/chrome.ts";
import { MONO } from "../core/frame.ts";
import { screenshot } from "./page.ts";
import { readPng } from "./png.ts";

export const BINS = 32;
export const CLASSES = " .:-=+*#%@";
const INK = 0.12;

export type Grey = { w: number; h: number; v: Float32Array };
export type Box = [number, number, number, number];
export type Measure = { box: Box; bins: number[]; ink: number };

export async function grey(pngPath: string): Promise<Grey> {
  const { w, h, lum } = readPng(new Uint8Array(await Bun.file(pngPath).arrayBuffer()));
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(lum[x]!, lum[(h - 1) * w + x]!);
  for (let y = 0; y < h; y++) border.push(lum[y * w]!, lum[y * w + w - 1]!);
  border.sort((p, q) => p - q);
  const bg = border[border.length >> 1]!;
  const v = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) v[i] = Math.max(0, (lum[i]! - bg) / (255 - bg));
  return { w, h, v };
}

function jpegSize(bytes: Uint8Array): { w: number; h: number } {
  let o = 2;
  while (o + 9 < bytes.length) {
    if (bytes[o] !== 0xff) throw new Error("JPEG marker expected");
    const marker = bytes[o + 1]!, len = (bytes[o + 2]! << 8) | bytes[o + 3]!;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { h: (bytes[o + 5]! << 8) | bytes[o + 6]!, w: (bytes[o + 7]! << 8) | bytes[o + 8]! };
    o += 2 + len;
  }
  throw new Error("JPEG has no frame header");
}

export async function imageAsPng(path: string, outDir: string): Promise<string> {
  const file = Bun.file(path);
  if (!(await file.exists())) throw new Error(`image not found: ${path}`);
  const ext = extname(path).toLowerCase();
  if (ext === ".png") return path;
  if (ext !== ".jpg" && ext !== ".jpeg") throw new Error(`${path}: expected a PNG or JPEG image`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const png = join(outDir, `reference-${Bun.hash(bytes).toString(36)}.png`);
  if (await Bun.file(png).exists()) return png;
  const size = jpegSize(bytes);
  await screenshot(`<!doctype html><style>html,body{margin:0;background:#000}img{display:block}</style><img src="${pathToFileURL(path).href}">`, join(outDir, "reference.html"), png, size);
  return png;
}

export function subjectBox(g: Grey): Box {
  const rc = new Int32Array(g.h), cc = new Int32Array(g.w);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++)
      if (g.v[y * g.w + x]! > INK) {
        rc[y] = rc[y]! + 1;
        cc[x] = cc[x]! + 1;
      }
  const first = (a: Int32Array) => a.findIndex((c) => c >= 2);
  const last = (a: Int32Array) => a.findLastIndex((c) => c >= 2);
  const box: Box = [first(cc), first(rc), last(cc), last(rc)];
  if (box[0] < 0 || box[2] <= box[0] || box[3] <= box[1]) throw new Error("no subject: every pixel is background");
  return box;
}

export function measure(g: Grey, n = BINS): Measure {
  const box = subjectBox(g);
  const [x0, y0, x1, y1] = box;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const sum = new Float64Array(n * n), cnt = new Float64Array(n * n);
  let ink = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const k = Math.floor(((y - y0) * n) / bh) * n + Math.floor(((x - x0) * n) / bw);
      sum[k] = sum[k]! + g.v[y * g.w + x]!;
      cnt[k] = cnt[k]! + 1;
      ink += g.v[y * g.w + x]!;
    }
  return { box, bins: [...sum].map((s, i) => s / cnt[i]!), ink: ink / (bw * bh) };
}

const pool = (bins: number[], n: number, f: number) => {
  const m = n / f, out = new Array<number>(m * m).fill(0);
  bins.forEach((v, i) => {
    const k = Math.floor(Math.floor(i / n) / f) * m + Math.floor((i % n) / f);
    out[k] = out[k]! + v / (f * f);
  });
  return out;
};

export function toneDistance(a: Measure, b: Measure, n = BINS): number {
  let total = 0;
  for (const f of [1, 2, 4]) {
    const pa = pool(a.bins, n, f), pb = pool(b.bins, n, f);
    let d = 0;
    pa.forEach((v, i) => (d += Math.abs(v - pb[i]!)));
    total += d / pa.length;
  }
  return (100 * total) / 3;
}

type Template = { ch: string; px: Float64Array; mass: number };

function blurred(a: Float64Array, w: number, h: number): Float64Array {
  const o = new Float64Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const xx = x + i, yy = y + j;
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) {
            s += a[yy * w + xx]!;
            n++;
          }
        }
      o[y * w + x] = s / n;
    }
  return o;
}

function feature(a: Float64Array, w: number, h: number): { px: Float64Array; mass: number; peak: number } {
  let peak = 0;
  for (const x of a) peak = Math.max(peak, x);
  const b = blurred(a, w, h);
  let sum = 0;
  for (const x of b) sum += x;
  return { px: b.map((x) => (sum > 0 ? x / sum : 0)), mass: peak > 0 ? sum / (peak * w * h) : 0, peak };
}

async function templates(w: number, h: number): Promise<Template[]> {
  const chars = [...CLASSES].slice(1);
  const script = `
    const W = ${w}, H = ${h}, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.font = (W / 0.602) + 'px ' + ${JSON.stringify(MONO)}; g.textBaseline = 'middle';
    return ${JSON.stringify(chars)}.map((ch) => { g.clearRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillText(ch, 0, H / 2); const d = g.getImageData(0, 0, W, H).data; const a = []; for (let i = 0; i < W * H; i++) a.push(d[i * 4 + 3] / 255); return a; });`;
  const raw: unknown = JSON.parse(await chromeEval("hillclimb-templates", script));
  if (!Array.isArray(raw) || raw.length !== chars.length) throw new Error("glyph templates are malformed");
  return raw.map((a: unknown, i) => {
    if (!Array.isArray(a) || a.length !== w * h || !a.every((x) => typeof x === "number")) throw new Error(`template ${chars[i]} is malformed`);
    const f = feature(Float64Array.from(a), w, h);
    return { ch: chars[i]!, px: f.px, mass: f.mass };
  });
}

function phase(len: number, period: number, profile: Float64Array): number {
  let best = 0, bestS = Infinity;
  for (let f = 0; f < period; f += 0.25) {
    let s = 0;
    for (let p = f; p < len; p += period) s += profile[Math.round(p)] ?? 0;
    if (s < bestS) {
      bestS = s;
      best = f;
    }
  }
  return best;
}

export type CellRead = { text: string; peaks: number[][] };

export async function readCells(g: Grey, pitch: [number, number]): Promise<CellRead> {
  const [PX, PY] = pitch;
  const tw = Math.round(PX), th = Math.round(PY);
  const tpl = await templates(tw, th);
  const colP = new Float64Array(g.w), rowP = new Float64Array(g.h);
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      colP[x] = colP[x]! + g.v[y * g.w + x]!;
      rowP[y] = rowP[y]! + g.v[y * g.w + x]!;
    }
  const fx = phase(g.w, PX, colP), fy = phase(g.h, PY, rowP);
  const [bx0, by0, bx1, by1] = subjectBox(g);
  const c0 = Math.floor((bx0 - fx) / PX), c1 = Math.floor((bx1 - fx) / PX), r0 = Math.floor((by0 - fy) / PY), r1 = Math.floor((by1 - fy) / PY);
  const lines: string[] = [];
  const peaks: number[][] = [];
  const cell = new Float64Array(tw * th);
  for (let r = r0; r <= r1; r++) {
    let line = "";
    const rowPeaks: number[] = [];
    for (let c = c0; c <= c1; c++) {
      const ox = Math.round(fx + c * PX), oy = Math.round(fy + r * PY);
      for (let y = 0; y < th; y++)
        for (let x = 0; x < tw; x++) {
          const xx = ox + x, yy = oy + y;
          cell[y * tw + x] = xx >= 0 && yy >= 0 && xx < g.w && yy < g.h ? g.v[yy * g.w + xx]! : 0;
        }
      const f = feature(cell, tw, th);
      rowPeaks.push(+f.peak.toFixed(3));
      if (f.peak < 0.05) {
        line += " ";
        continue;
      }
      let best = "?", bd = Infinity;
      for (const t of tpl) {
        let d = Infinity;
        for (let dy = -4; dy <= 4; dy++)
          for (let dx = -3; dx <= 3; dx++) {
            let s = 0;
            for (let y = 0; y < th; y++)
              for (let x = 0; x < tw; x++) {
                const xx = x + dx, yy = y + dy;
                const tv = xx >= 0 && yy >= 0 && xx < tw && yy < th ? t.px[yy * tw + xx]! : 0;
                s += (tv - f.px[y * tw + x]!) ** 2;
              }
            d = Math.min(d, s);
          }
        d = d * tw * th + 0.5 * (t.mass - f.mass) ** 2;
        if (d < bd) {
          bd = d;
          best = t.ch;
        }
      }
      line += best;
    }
    lines.push(line.trimEnd());
    peaks.push(rowPeaks);
  }
  return { text: lines.join("\n"), peaks };
}

export type Histogram = { counts: Map<string, number>; total: number };

export function histogram(text: string): Histogram {
  const counts = new Map<string, number>();
  let total = 0;
  for (const ch of text) {
    if (ch === " " || ch === "\n") continue;
    const k = CLASSES.includes(ch) ? ch : "other";
    counts.set(k, (counts.get(k) ?? 0) + 1);
    total++;
  }
  return { counts, total };
}

export function histDistance(a: Histogram, b: Histogram): number {
  let d = 0;
  for (const k of [...CLASSES.slice(1), "other"]) d += Math.abs((a.counts.get(k) ?? 0) / (a.total || 1) - (b.counts.get(k) ?? 0) / (b.total || 1));
  return (100 * d) / 2;
}

export const histLine = (h: Histogram) => [...CLASSES.slice(1), "other"].map((k) => `${k === "other" ? "oth" : k}${Math.round((100 * (h.counts.get(k) ?? 0)) / (h.total || 1))}`).join(" ");
