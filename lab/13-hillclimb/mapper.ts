import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { BLANK, makeArt, type Art } from "../core/art.ts";
import { chromeEval } from "../core/chrome.ts";
import type { Field } from "../core/field.ts";
import { MONO } from "../core/frame.ts";
import { GX, GY } from "../02-shape/glyphs.ts";
import { LAYOUT_6, type Layout } from "../02-shape/shape.ts";
import { LOOK_SPECS, type LookSpec, type Params } from "./params.ts";

const OUT = join(import.meta.dir, "out");

function glyphScript(spec: LookSpec, chars: string): string {
  return `
      const S = 160, W = Math.round(${spec.advance + spec.spacing} * S), H = Math.round(${spec.line} * S), GX = ${GX}, GY = ${GY};
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.font = S + 'px ' + ${JSON.stringify(MONO)}; g.textBaseline = 'alphabetic';
      const m = g.measureText('M');
      const base = (${spec.line} * S - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
      return [...${JSON.stringify(chars)}].map(ch => {
        g.clearRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillText(ch, 0, base);
        const d = g.getImageData(0, 0, W, H).data, out = new Array(GX * GY).fill(0), n = new Array(GX * GY).fill(0);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = Math.min(GY - 1, Math.floor(y * GY / H)) * GX + Math.min(GX - 1, Math.floor(x * GX / W)); out[k] += d[(y * W + x) * 4 + 3] / 255; n[k]++; }
        return out.map((v, i) => +(v / n[i]).toFixed(4));
      });`;
}

const tables = new Map<string, Promise<Map<string, Float32Array>>>();

function glyphGrids(spec: LookSpec, chars: string): Promise<Map<string, Float32Array>> {
  const script = glyphScript(spec, chars);
  const key = Bun.hash(script).toString(36);
  let hit = tables.get(key);
  if (!hit) {
    hit = (async () => {
      mkdirSync(OUT, { recursive: true });
      const file = join(OUT, `glyphs-${spec.id}-${key}.json`);
      if (!existsSync(file)) await Bun.write(file, await chromeEval(`glyphs-${spec.id}`, script));
      const raw: unknown = JSON.parse(await Bun.file(file).text());
      const list = [...chars];
      if (!Array.isArray(raw) || raw.length !== list.length) throw new Error(`glyph table ${file} has the wrong length`);
      const out = new Map<string, Float32Array>();
      raw.forEach((g: unknown, i) => {
        if (!Array.isArray(g) || g.length !== GX * GY || !g.every((v) => typeof v === "number")) throw new Error(`glyph ${i} in ${file} is malformed`);
        out.set(list[i]!, Float32Array.from(g));
      });
      return out;
    })();
    tables.set(key, hit);
  }
  return hit;
}

type Regions = Int32Array[];

function regions(layout: Layout, centres: [number, number][], gw: number, gh: number, aspect: number, ox = 0, oy = 0, span = 1): Regions {
  return centres.map(([cx, cy]) => {
    const idx: number[] = [];
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        const fx = ox + ((x + 0.5) / gw) * span, fy = oy + ((y + 0.5) / gh) * span;
        if (Math.hypot((fx - cx) * aspect, fy - cy) < layout.radius) idx.push(y * gw + x);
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

export const toneFor = (p: Params) => (lum: number, cover: number) => {
  const lit = Math.max(0, Math.min(1, (Math.pow(lum, p.gamma) * p.gain - p.black) / (1 - p.black)));
  return lit * (p.lift + (1 - p.lift) * cover);
};

function isEdge(f: Field, x0: number, y0: number, coverFrac: number, p: Params): boolean {
  if (coverFrac < p.edgeCover) return true;
  const first = f.id[y0 * f.w + x0]!;
  let dmin = Infinity, dmax = -Infinity;
  for (let y = y0; y < y0 + f.sy; y++)
    for (let x = x0; x < x0 + f.sx; x++) {
      const i = y * f.w + x;
      if (p.edgeId && f.id[i] !== first) return true;
      dmin = Math.min(dmin, f.depth[i]!);
      dmax = Math.max(dmax, f.depth[i]!);
    }
  return dmax - dmin > p.edgeDepth;
}

export function spread(f: Field, c: number, r: number): number {
  let x = 0, y = 0, z = 0;
  for (let yy = r * f.sy; yy < (r + 1) * f.sy; yy++)
    for (let xx = c * f.sx; xx < (c + 1) * f.sx; xx++) {
      const i = (yy * f.w + xx) * 3;
      x += f.normal[i]!;
      y += f.normal[i + 1]!;
      z += f.normal[i + 2]!;
    }
  return Math.hypot(x, y, z) / (f.sx * f.sy);
}

export type Mapper = (f: Field) => Art;

export async function hybrid(p: Params): Promise<Mapper> {
  const spec = LOOK_SPECS[p.look];
  const layout = LAYOUT_6;
  const K = layout.inner.length;
  const grids = await glyphGrids(spec, [...new Set([...p.edgeSet, ...p.ramp, " "])].join(""));
  const edgeChars = [...p.edgeSet].filter((ch) => ch !== " ");
  const aspect = (spec.advance + spec.spacing) / spec.line;
  const gw = regions(layout, layout.inner, GX, GY, aspect);
  const vecOf = (ch: string) => {
    const v = new Float64Array(K);
    const g = grids.get(ch)!;
    regionMeans(gw, (i) => g[i]!, v);
    return v;
  };
  const raw = new Map([...grids.keys()].map((ch) => [ch, vecOf(ch)]));
  let max = 0;
  for (const ch of new Set([...p.edgeSet])) for (const x of raw.get(ch)!) max = Math.max(max, x);
  const vecs = edgeChars.map((ch) => raw.get(ch)!.map((x) => x / max));
  const ramp = [...p.ramp];
  const rampCover = ramp.map((ch) => {
    const g = p.legacyRampCover && !p.edgeSet.includes(ch) ? grids.get(" ")! : grids.get(ch)!;
    let s = 0;
    for (const x of g) s += x;
    return s / g.length / max;
  });
  const curve = (tone: number) => {
    const q = Math.max(0, Math.min(1, tone)) * (rampCover.length - 1), i = Math.floor(q), t = q - i;
    return rampCover[i]! * (1 - t) + (rampCover[Math.min(rampCover.length - 1, i + 1)] ?? 0) * t;
  };
  const tone = toneFor(p);
  const fg = (t: number) => (p.fg[0] === 1 && p.fg[1] === 1 ? t : Math.min(1, p.fg[0] * Math.pow(t, p.fg[1])));
  const [global, directional] = p.contrast;

  return (f) => {
    const inner = regions(layout, layout.inner, f.sx, f.sy, f.sx / f.sy);
    const S = 3;
    const outer = regions(layout, layout.outer, f.sx * S, f.sy * S, f.sx / f.sy, -1, -1, S);
    const v = new Float64Array(K), e = new Float64Array(K);
    const n = f.sx * f.sy;
    const tones = new Float64Array(f.cols * f.rows).fill(-1), fracs = new Float64Array(f.cols * f.rows);
    for (let r = 0; r < f.rows; r++)
      for (let c = 0; c < f.cols; c++) {
        let cover = 0, lum = 0;
        for (let y = r * f.sy; y < (r + 1) * f.sy; y++)
          for (let x = c * f.sx; x < (c + 1) * f.sx; x++) {
            cover += f.cover[y * f.w + x]!;
            lum += f.lum[y * f.w + x]!;
          }
        if (cover === 0) continue;
        fracs[r * f.cols + c] = cover / n;
        tones[r * f.cols + c] = tone(lum / cover, cover / n) * (p.crease && cover === n && spread(f, c, r) < p.crease.below ? p.crease.tone : 1);
      }
    const { below, contrast, reach } = p.localBlank;
    const quiet = (c: number, r: number) => {
      const t = tones[r * f.cols + c]!;
      if (t < 0 || t >= below) return false;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const cc = c + dx, rr = r + dy;
          if (cc >= 0 && rr >= 0 && cc < f.cols && rr < f.rows && tones[rr * f.cols + cc]! - t >= contrast) return false;
        }
      return true;
    };
    const blanked = new Uint8Array(f.cols * f.rows);
    if (below > 0 && reach === "all") for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (quiet(c, r)) blanked[r * f.cols + c] = 1;
    if (below > 0 && reach === "outside") {
      const outside = new Uint8Array(f.cols * f.rows);
      const queue: number[] = [];
      for (let r = 0; r < f.rows; r++)
        for (let c = 0; c < f.cols; c++)
          if ((r === 0 || c === 0 || r === f.rows - 1 || c === f.cols - 1) && tones[r * f.cols + c]! < 0) {
            outside[r * f.cols + c] = 1;
            queue.push(r * f.cols + c);
          }
      while (queue.length > 0) {
        const i = queue.pop()!, c = i % f.cols, r = (i - c) / f.cols;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const cc = c + dx, rr = r + dy, j = rr * f.cols + cc;
            if (cc < 0 || rr < 0 || cc >= f.cols || rr >= f.rows || outside[j]) continue;
            const empty = tones[j]! < 0;
            if ((empty && dx * dy === 0) || (!empty && quiet(cc, rr))) {
              outside[j] = 1;
              if (!empty) blanked[j] = 1;
              queue.push(j);
            }
          }
      }
    }
    return makeArt(spec.css, f.cols, f.rows, (c, r) => {
      const x0 = c * f.sx, y0 = r * f.sy;
      const t = tones[r * f.cols + c]!, frac = fracs[r * f.cols + c]!;
      if (t < 0 || t < p.blank) return BLANK;
      if (blanked[r * f.cols + c]) return BLANK;
      if (!isEdge(f, x0, y0, frac, p) || edgeChars.length === 0) {
        const i = Math.max(1, Math.min(ramp.length - 1, Math.round(t * (ramp.length - 1))));
        return { ch: ramp[i]!, fg: fg(t), bg: 0 };
      }
      regionMeans(inner, (i) => f.lum[(y0 + Math.floor(i / f.sx)) * f.w + x0 + (i % f.sx)]!, v);
      for (let k = 0; k < K; k++) v[k] = curve(tone(v[k]!, frac));
      if (directional !== 1) {
        regionMeans(outer, (i) => {
          const gx = x0 - f.sx + (i % (f.sx * S)), gy = y0 - f.sy + Math.floor(i / (f.sx * S));
          return gx < 0 || gy < 0 || gx >= f.w || gy >= f.h ? 0 : f.lum[gy * f.w + gx]!;
        }, e);
        for (let k = 0; k < K; k++) e[k] = curve(tone(e[k]!, frac));
        for (let k = 0; k < K; k++) {
          const m = Math.max(v[k]!, e[k]!);
          if (m > 0) v[k] = Math.pow(v[k]! / m, directional) * m;
        }
      }
      let m = 0;
      for (let k = 0; k < K; k++) m = Math.max(m, v[k]!);
      if (m > 0 && global !== 1) for (let k = 0; k < K; k++) v[k] = Math.pow(v[k]! / m, global) * m;
      let best = 0, bestD = Infinity;
      vecs.forEach((gv, g) => {
        let d = 0;
        for (let k = 0; k < K; k++) d += (v[k]! - gv[k]!) ** 2;
        if (d < bestD) {
          bestD = d;
          best = g;
        }
      });
      return { ch: edgeChars[best]!, fg: fg(t), bg: 0 };
    });
  };
}
