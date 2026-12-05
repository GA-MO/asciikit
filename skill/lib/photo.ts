import { gridFor } from "./raymarch.ts";
import type { Image } from "./scene.ts";
import { shadeHalf, type Tone } from "./tone.ts";

export type Half = number | null;
export type Blocks = { cols: number; rows: number; top: Half[]; bottom: Half[] };

export const PHOTO_WORK = 1024;
const MARGIN = 0.06, ON = 0.3;

type Plane = { w: number; h: number; lum: Float32Array; alpha: Float32Array };

function shrink(img: Image): Plane {
  const s = Math.min(1, PHOTO_WORK / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
  const lum = new Float32Array(w * h), alpha = new Float32Array(w * h), rgb = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * img.width) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * img.width) / w));
      const y0 = Math.floor((y * img.height) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * img.height) / h));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const o = (yy * img.width + xx) * 4, k = img.data[o + 3]! / 255;
          r += img.data[o]! * k;
          g += img.data[o + 1]! * k;
          b += img.data[o + 2]! * k;
          a += k;
          n++;
        }
      const i = y * w + x;
      alpha[i] = a / n;
      rgb[i * 3] = a > 0 ? r / a : 0;
      rgb[i * 3 + 1] = a > 0 ? g / a : 0;
      rgb[i * 3 + 2] = a > 0 ? b / a : 0;
      lum[i] = (0.2126 * rgb[i * 3]! + 0.7152 * rgb[i * 3 + 1]! + 0.0722 * rgb[i * 3 + 2]!) / 255;
    }
  if (alpha.every((a) => a > 0.98)) cutBorder(w, h, rgb, alpha);
  return { w, h, lum, alpha };
}

function cutBorder(w: number, h: number, rgb: Float32Array, alpha: Float32Array) {
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
  const bin = (i: number) => (Math.floor(rgb[i * 3]! / 16) * 16 + Math.floor(rgb[i * 3 + 1]! / 16)) * 16 + Math.floor(rgb[i * 3 + 2]! / 16);
  const counts = new Map<number, number>();
  for (const i of border) counts.set(bin(i), (counts.get(bin(i)) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
  const members = border.filter((i) => bin(i) === top);
  const bg = [0, 1, 2].map((k) => members.reduce((s, i) => s + rgb[i * 3 + k]!, 0) / members.length);
  const dist = (i: number) => Math.hypot(rgb[i * 3]! - bg[0]!, rgb[i * 3 + 1]! - bg[1]!, rgb[i * 3 + 2]! - bg[2]!);
  const near = border.map(dist).filter((d) => d < 48).sort((a, b) => a - b);
  const limit = Math.min(60, Math.max(20, (near[Math.floor(near.length * 0.9)] ?? 0) * 2));
  const seen = new Uint8Array(w * h), stack: number[] = [];
  for (const i of border)
    if (!seen[i] && dist(i) < limit) {
      seen[i] = 1;
      stack.push(i);
    }
  while (stack.length > 0) {
    const i = stack.pop()!, x = i % w, y = (i - x) / w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1])
      if (j >= 0 && !seen[j] && dist(j) < limit) {
        seen[j] = 1;
        stack.push(j);
      }
  }
  for (let i = 0; i < w * h; i++) if (seen[i]) alpha[i] = 0;
}

function bilinear(p: Plane, data: Float32Array, x: number, y: number): number {
  if (x < 0 || y < 0 || x > p.w - 1 || y > p.h - 1) return 0;
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(p.w - 1, x0 + 1), y1 = Math.min(p.h - 1, y0 + 1), fx = x - x0, fy = y - y0;
  return (data[y0 * p.w + x0]! * (1 - fx) + data[y0 * p.w + x1]! * fx) * (1 - fy) + (data[y1 * p.w + x0]! * (1 - fx) + data[y1 * p.w + x1]! * fx) * fy;
}

export function photoBlocks(img: Image, tone: Tone, cols: number, aspect?: number): Blocks {
  const p = shrink(img);
  let x0 = p.w, y0 = p.h, x1 = -1, y1 = -1;
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++)
      if (p.alpha[y * p.w + x]! > 0.5) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < 0) throw new Error("photo: no subject found. The picture is see-through everywhere, or the whole picture matches its border colour; use a PNG with a transparent background around the subject");
  const inside: number[] = [];
  for (let i = 0; i < p.w * p.h; i++) if (p.alpha[i]! > 0.5) inside.push(p.lum[i]!);
  inside.sort((a, b) => a - b);
  const lo = inside[Math.floor(inside.length * 0.02)] ?? 0, hi = inside[Math.floor(inside.length * 0.98)] ?? 1;
  const grid = gridFor("blocks", cols, aspect), W = grid.cols * grid.sx, H = grid.rows * grid.sy;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, s = Math.min((W * (1 - 2 * MARGIN)) / bw, (H * (1 - 2 * MARGIN)) / bh);
  const ox = (W - bw * s) / 2, oy = (H - bh * s) / 2;
  const at = (fx: number, fy: number) => {
    const ix = x0 + (fx + 0.5 - ox) / s - 0.5, iy = y0 + (fy + 0.5 - oy) / s - 0.5;
    const a = bilinear(p, p.alpha, ix, iy);
    return { a, l: a < 0.02 ? 0 : Math.min(1, Math.max(0.04, (bilinear(p, p.lum, ix, iy) - lo) / (hi - lo || 1))) };
  };
  const half = (c: number, r: number, from: number, to: number): Half => {
    let lum = 0, cover = 0, n = 0;
    for (let y = r * grid.sy + from; y < r * grid.sy + to; y++)
      for (let x = c * grid.sx; x < (c + 1) * grid.sx; x++) {
        const { a, l } = at(x, y);
        lum += a * l;
        cover += a;
        n++;
      }
    const frac = cover / n;
    return frac > ON ? shadeHalf(Math.pow(lum / cover, 0.8) * (0.4 + 0.6 * frac), tone) : null;
  };
  const top: Half[] = [], bottom: Half[] = [];
  for (let r = 0; r < grid.rows; r++)
    for (let c = 0; c < grid.cols; c++) {
      top.push(half(c, r, 0, grid.sy / 2));
      bottom.push(half(c, r, grid.sy / 2, grid.sy));
    }
  return { cols: grid.cols, rows: grid.rows, top, bottom };
}
