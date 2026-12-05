import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromeEval } from "./chrome.ts";

export type Raster = { w: number; h: number; lum: Float32Array; alpha: Float32Array };
export type RasterJob = { key: string; src: string; fit: "fill" | "contain" };

const CACHE = join(import.meta.dir, "out", "raster");

export const svgUrl = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

export async function pngUrl(path: string) {
  return `data:image/png;base64,${Buffer.from(await Bun.file(path).arrayBuffer()).toString("base64")}`;
}

const rasterScript = (jobs: RasterJob[], w: number, h: number) => `
    const jobs = ${JSON.stringify(jobs)}, W = ${w}, H = ${h}, res = {};
    for (const job of jobs) {
      const im = new Image(); im.src = job.src; await im.decode();
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d', { willReadFrequently: true });
      if (job.fit === 'fill') g.drawImage(im, 0, 0, W, H);
      else { const m = 0.06, s = Math.min(W * (1 - 2 * m) / im.naturalWidth, H * (1 - 2 * m) / im.naturalHeight); const iw = im.naturalWidth * s, ih = im.naturalHeight * s; g.drawImage(im, (W - iw) / 2, (H - ih) / 2, iw, ih); }
      const d = g.getImageData(0, 0, W, H).data, b = new Uint8Array(W * H * 2);
      for (let i = 0; i < W * H; i++) { b[i * 2] = Math.round(0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]); b[i * 2 + 1] = d[i * 4 + 3]; }
      let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
      res[job.key] = btoa(s);
    }
    return res;`;
const SCRIPT_HASH = Bun.hash(rasterScript([], 0, 0)).toString(36);
const memory = new Map<string, Raster>();
const cachePath = (job: RasterJob, w: number, h: number) => join(CACHE, `${job.key}-${w}x${h}-${Bun.hash(job.src + job.fit).toString(36)}-${SCRIPT_HASH}.bin`);

function unpack(bytes: Uint8Array, w: number, h: number): Raster {
  const n = w * h;
  if (bytes.length !== n * 2) throw new Error(`raster has ${bytes.length} bytes, expected ${n * 2}`);
  const lum = new Float32Array(n), alpha = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    lum[i] = bytes[i * 2]! / 255;
    alpha[i] = bytes[i * 2 + 1]! / 255;
  }
  return { w, h, lum, alpha };
}

export async function rasterize(jobs: RasterJob[], w: number, h: number): Promise<Map<string, Raster>> {
  mkdirSync(CACHE, { recursive: true });
  const out = new Map<string, Raster>();
  const todo: RasterJob[] = [];
  for (const job of jobs) {
    const p = cachePath(job, w, h);
    const hit = memory.get(p);
    if (hit) out.set(job.key, hit);
    else if (existsSync(p)) {
      const r = unpack(new Uint8Array(await Bun.file(p).arrayBuffer()), w, h);
      memory.set(p, r);
      out.set(job.key, r);
    } else todo.push(job);
  }
  if (todo.length === 0) return out;
  const script = rasterScript(todo, w, h);
  const parsed: unknown = JSON.parse(await chromeEval("raster", script, 20000));
  if (typeof parsed !== "object" || parsed === null) throw new Error("raster result is not an object");
  const table = new Map(Object.entries(parsed));
  for (const job of todo) {
    const b64 = table.get(job.key);
    if (typeof b64 !== "string") throw new Error(`raster missing ${job.key}`);
    const bytes = new Uint8Array(Buffer.from(b64, "base64"));
    await Bun.write(cachePath(job, w, h), bytes);
    const r = unpack(bytes, w, h);
    memory.set(cachePath(job, w, h), r);
    out.set(job.key, r);
  }
  return out;
}

export function sampleBilinear(r: { w: number; h: number }, data: Float32Array, x: number, y: number, outside = 0): number {
  if (x < 0 || y < 0 || x > r.w - 1 || y > r.h - 1) return outside;
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(r.w - 1, x0 + 1), y1 = Math.min(r.h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const a = data[y0 * r.w + x0]!, b = data[y0 * r.w + x1]!, c = data[y1 * r.w + x0]!, d = data[y1 * r.w + x1]!;
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k--;
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    d[q] = (q - v[k]!) * (q - v[k]!) + f[v[k]!]!;
  }
}

function edt(inside: (i: number) => boolean, w: number, h: number): Float32Array {
  const INF = 1e20, n = Math.max(w, h);
  const grid = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = inside(i) ? 0 : INF;
  const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x]!;
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y]!;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x]!;
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x]!;
  }
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = Math.sqrt(grid[i]!);
  return out;
}

export function signedDistance(r: Raster): Float32Array {
  const outside = edt((i) => r.alpha[i]! >= 0.5, r.w, r.h);
  const inside = edt((i) => r.alpha[i]! < 0.5, r.w, r.h);
  const sd = new Float32Array(r.w * r.h);
  for (let i = 0; i < sd.length; i++) sd[i] = outside[i]! - inside[i]!;
  return sd;
}
