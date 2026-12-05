import { BLANK, makeArt, type Art } from "../core/art.ts";
import type { Field } from "../core/field.ts";
import { LOOKS, cellWidth } from "../core/frame.ts";
import { GX, GY, type GlyphTable } from "./glyphs.ts";
import { toneOf } from "../01-density/density.ts";

export type Layout = { name: string; inner: [number, number][]; outer: [number, number][]; radius: number };

const STAGGER = 0.05;
const ring = (cx: number, cy: number): [number, number] => [cx + (cx - 0.5) * 1.15, cy + (cy - 0.5) * 1.15];
const six: [number, number][] = [
  [0.27, 0.2 - STAGGER], [0.73, 0.2 + STAGGER],
  [0.27, 0.5 - STAGGER], [0.73, 0.5 + STAGGER],
  [0.27, 0.8 - STAGGER], [0.73, 0.8 + STAGGER],
];
const twelve: [number, number][] = [];
for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) twelve.push([(x + 0.5) / 3, (y + 0.5) / 4]);

export const LAYOUT_6: Layout = { name: "6 circles", inner: six, outer: six.map(([x, y]) => ring(x, y)), radius: 0.26 };
export const LAYOUT_12: Layout = { name: "12 circles", inner: twelve, outer: twelve.map(([x, y]) => ring(x, y)), radius: 0.18 };

export type Contrast = { global: number; directional: number };
export const NO_CONTRAST: Contrast = { global: 1, directional: 1 };
export const CONTRAST: Contrast = { global: 1.6, directional: 2.2 };

type Regions = Int32Array[];

function regions(layout: Layout, centres: [number, number][], gw: number, gh: number, aspect: number, ox = 0, oy = 0, span = 1): Regions {
  return centres.map(([cx, cy]) => {
    const idx: number[] = [];
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        const fx = ox + ((x + 0.5) / gw) * span, fy = oy + ((y + 0.5) / gh) * span;
        const d = Math.hypot((fx - cx) * aspect, fy - cy);
        if (d < layout.radius) idx.push(y * gw + x);
      }
    if (idx.length === 0) throw new Error(`layout ${layout.name} region at ${cx},${cy} covers no samples at ${gw}x${gh}`);
    return Int32Array.from(idx);
  });
}

function regionMeans(rs: Regions, data: (i: number) => number, out: Float64Array) {
  rs.forEach((idx, k) => {
    let s = 0;
    for (const i of idx) s += data(i);
    out[k] = s / idx.length;
  });
}

export type Matcher = (f: Field) => Art;

function isEdge(f: Field, x0: number, y0: number, coverFrac: number): boolean {
  if (coverFrac < 0.9) return true;
  const first = f.id[y0 * f.w + x0]!;
  let dmin = Infinity, dmax = -Infinity;
  for (let y = y0; y < y0 + f.sy; y++)
    for (let x = x0; x < x0 + f.sx; x++) {
      const i = y * f.w + x;
      if (f.id[i] !== first) return true;
      dmin = Math.min(dmin, f.depth[i]!);
      dmax = Math.max(dmax, f.depth[i]!);
    }
  return dmax - dmin > 0.35;
}

export const TONE_RAMP = " .:-=+*#%@";

export type Gate = "every" | "silhouette";

export function shapeMatcher(table: GlyphTable, layout: Layout, contrast: Contrast, gate: Gate = "every", candidates: string = table.chars): Matcher {
  const K = layout.inner.length;
  const chars = [...table.chars];
  const aspect = cellWidth(table.look) / LOOKS[table.look].line;
  const gw = regions(layout, layout.inner, GX, GY, aspect);
  const vecs = table.grids.map((g) => {
    const v = new Float64Array(K);
    regionMeans(gw, (i) => g[i]!, v);
    return v;
  });
  let max = 0;
  for (const v of vecs) for (const x of v) max = Math.max(max, x);
  for (const v of vecs) for (let k = 0; k < K; k++) v[k] = v[k]! / max;
  const rampCover = [...TONE_RAMP].map((ch) => {
    const g = table.grids[chars.indexOf(ch)];
    if (!g) throw new Error(`the glyph table has no "${ch}"; the tone ramp needs every ramp glyph measured`);
    let s = 0;
    for (const x of g) s += x;
    return s / g.length / max;
  });
  const curve = (tone: number) => {
    const p = Math.max(0, Math.min(1, tone)) * (rampCover.length - 1), i = Math.floor(p), t = p - i;
    return rampCover[i]! * (1 - t) + (rampCover[Math.min(rampCover.length - 1, i + 1)] ?? 0) * t;
  };

  const allowed = new Set([...candidates]);

  return (f) => {
    const inner = regions(layout, layout.inner, f.sx, f.sy, f.sx / f.sy);
    const S = 3;
    const outer = regions(layout, layout.outer, f.sx * S, f.sy * S, f.sx / f.sy, -1, -1, S);
    const v = new Float64Array(K), e = new Float64Array(K);
    return makeArt("spaced", f.cols, f.rows, (c, r) => {
      const x0 = c * f.sx, y0 = r * f.sy;
      let cover = 0, lum = 0;
      for (let y = y0; y < y0 + f.sy; y++)
        for (let x = x0; x < x0 + f.sx; x++) {
          cover += f.cover[y * f.w + x]!;
          lum += f.lum[y * f.w + x]!;
        }
      if (cover === 0) return BLANK;
      const lift = 0.4 + 0.6 * (cover / (f.sx * f.sy));
      regionMeans(inner, (i) => f.lum[(y0 + Math.floor(i / f.sx)) * f.w + x0 + (i % f.sx)]!, v);
      for (let k = 0; k < K; k++) v[k] = curve(Math.pow(v[k]!, 0.8) * lift);
      if (contrast.directional !== 1) {
        regionMeans(outer, (i) => {
          const gx = x0 - f.sx + (i % (f.sx * S)), gy = y0 - f.sy + Math.floor(i / (f.sx * S));
          return gx < 0 || gy < 0 || gx >= f.w || gy >= f.h ? 0 : f.lum[gy * f.w + gx]!;
        }, e);
        for (let k = 0; k < K; k++) e[k] = curve(Math.pow(e[k]!, 0.8) * lift);
        for (let k = 0; k < K; k++) {
          const m = Math.max(v[k]!, e[k]!);
          if (m > 0) v[k] = Math.pow(v[k]! / m, contrast.directional) * m;
        }
      }
      let m = 0;
      for (let k = 0; k < K; k++) m = Math.max(m, v[k]!);
      if (m > 0 && contrast.global !== 1) for (let k = 0; k < K; k++) v[k] = Math.pow(v[k]! / m, contrast.global) * m;
      const n = f.sx * f.sy;
      const tone = toneOf(lum / cover, cover / n);
      if (gate === "silhouette" && !isEdge(f, x0, y0, cover / n)) {
        const i = Math.max(1, Math.min(TONE_RAMP.length - 1, Math.round(tone * (TONE_RAMP.length - 1))));
        return { ch: TONE_RAMP[i]!, fg: tone, bg: 0 };
      }
      let best = 0, bestD = Infinity;
      for (let g = 0; g < vecs.length; g++) {
        if (chars[g] === " " || !allowed.has(chars[g]!)) continue;
        const gv = vecs[g]!;
        let d = 0;
        for (let k = 0; k < K; k++) {
          const t = v[k]! - gv[k]!;
          d += t * t;
        }
        if (d < bestD) {
          bestD = d;
          best = g;
        }
      }
      const ch = chars[best]!;
      return { ch, fg: tone, bg: 0 };
    });
  };
}
