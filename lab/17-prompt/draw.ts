import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { hybridMatcher } from "../02-shape/method.ts";
import type { Art } from "../core/art.ts";
import { emptyField, screenU, screenV, type Field } from "../core/field.ts";
import { CAMERA_Z, FOCAL, LIGHT, gridFor, type Grid } from "../core/frame.ts";
import { rasterize, sampleBilinear, signedDistance, svgUrl } from "../core/raster.ts";
import { add, clamp, dot, len, mul, norm, sub, type V } from "../core/vec.ts";
import { parseSceneModule, type Light, type Node, type Scene, type Vec3 } from "./api.ts";

type Box = { lo: V; hi: V };
type Leaf = { id: number; tone: number | null };
type Solid = { d: (p: V) => number; leaf: (p: V) => Leaf; box: Box };
type Ctx = { tone: number | null; id: number | null; next: { id: number }; texts: Map<string, Glyphs> };
type Glyphs = { sd: Float32Array; w: number; h: number; cx: number; cy: number; halfW: number; halfH: number };

const FONT_PX = 100, CAP_PX = 72, PX_SCALE = 1.5, TEXT_H = 160;

const toV = (v: Vec3): V => [v[0], v[1], v[2]];

function textSvg(text: string) {
  const w = [...text].length * FONT_PX + 60;
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&apos;").replace(/"/g, "&quot;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${TEXT_H}" width="${w}" height="${TEXT_H}"><text x="${w / 2}" y="115" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="900" font-size="${FONT_PX}" fill="#fff">${esc}</text></svg>`;
  return { svg, w: Math.round(w * PX_SCALE), h: Math.round(TEXT_H * PX_SCALE) };
}

const glyphCache = new Map<string, Glyphs>();

function textsIn(n: Node, out: Set<string>) {
  if (n.kind === "text") out.add(n.text);
  else if (n.kind === "union" || n.kind === "smooth" || n.kind === "intersect") n.kids.forEach((k) => textsIn(k, out));
  else if (n.kind === "subtract") [n.base, ...n.cutters].forEach((k) => textsIn(k, out));
  else if ("kid" in n) textsIn(n.kid, out);
}

async function loadTexts(texts: Set<string>): Promise<Map<string, Glyphs>> {
  const bySize = new Map<string, { w: number; h: number; jobs: { key: string; src: string; text: string }[] }>();
  for (const text of texts) {
    if (glyphCache.has(text)) continue;
    const { svg, w, h } = textSvg(text);
    const group = bySize.get(`${w}x${h}`) ?? { w, h, jobs: [] };
    group.jobs.push({ key: `p17-text-${Bun.hash(text).toString(36)}`, src: svgUrl(svg), text });
    bySize.set(`${w}x${h}`, group);
  }
  for (const { w, h, jobs } of bySize.values()) {
    const rasters = await rasterize(jobs.map((j) => ({ key: j.key, src: j.src, fit: "fill" })), w, h);
    for (const job of jobs) {
      const r = rasters.get(job.key);
      if (!r) throw new Error(`text3d: the browser returned no raster for ${JSON.stringify(job.text)}`);
      let x0 = w, x1 = -1, y0 = h, y1 = -1;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (r.alpha[y * w + x]! >= 0.5) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
      if (x1 < 0) throw new Error(`text3d: the browser drew nothing for ${JSON.stringify(job.text)} (no heavy sans-serif font found?)`);
      if (x0 === 0 || y0 === 0 || x1 === w - 1 || y1 === h - 1) throw new Error(`text3d: ${JSON.stringify(job.text)} did not fit its raster`);
      glyphCache.set(job.text, { sd: signedDistance(r), w, h, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, halfW: (x1 - x0) / 2 + 1, halfH: (y1 - y0) / 2 + 1 });
    }
  }
  const out = new Map<string, Glyphs>();
  for (const text of texts) out.set(text, glyphCache.get(text)!);
  return out;
}

const boxOf = (lo: V, hi: V): Box => ({ lo, hi });
const sym = (x: number, y: number, z: number): Box => boxOf([-x, -y, -z], [x, y, z]);
const corners = (b: Box): V[] => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.hi[0] : b.lo[0], i & 2 ? b.hi[1] : b.lo[1], i & 4 ? b.hi[2] : b.lo[2]]);
function boxAround(points: V[]): Box {
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (const p of points)
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a]!, p[a]!);
      hi[a] = Math.max(hi[a]!, p[a]!);
    }
  return { lo, hi };
}
const joinBoxes = (bs: Box[]) => boxAround(bs.flatMap((b) => [b.lo, b.hi]));
function boxDist(b: Box, p: V) {
  const qx = Math.max(b.lo[0] - p[0], p[0] - b.hi[0]), qy = Math.max(b.lo[1] - p[1], p[1] - b.hi[1]), qz = Math.max(b.lo[2] - p[2], p[2] - b.hi[2]);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
}

function rotation(deg: Vec3): number[] {
  const [a, b, c] = deg.map((d) => (d * Math.PI) / 180);
  const ca = Math.cos(a!), sa = Math.sin(a!), cb = Math.cos(b!), sb = Math.sin(b!), cc = Math.cos(c!), sc = Math.sin(c!);
  return [
    cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa,
    sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa,
    -sb, cb * sa, cb * ca,
  ];
}
const apply = (m: number[], p: V): V => [m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2], m[3]! * p[0] + m[4]! * p[1] + m[5]! * p[2], m[6]! * p[0] + m[7]! * p[1] + m[8]! * p[2]];
const applyT = (m: number[], p: V): V => [m[0]! * p[0] + m[3]! * p[1] + m[6]! * p[2], m[1]! * p[0] + m[4]! * p[1] + m[7]! * p[2], m[2]! * p[0] + m[5]! * p[1] + m[8]! * p[2]];

const smin = (a: number, b: number, k: number) => {
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return b * (1 - h) + a * h - k * h * (1 - h);
};

function roundCone(a: V, b: V, r1: number, r2: number) {
  const ba = sub(b, a), l2 = dot(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  return (p: V) => {
    const pa = sub(p, a), y = dot(pa, ba), z = y - l2;
    const xv = sub(mul(pa, l2), mul(ba, y)), x2 = dot(xv, xv);
    const y2 = y * y * l2, z2 = z * z * l2, k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
  };
}

function segment(a: V, b: V, r: number) {
  const ba = sub(b, a), bb = dot(ba, ba);
  return (p: V) => {
    const pa = sub(p, a);
    return len(sub(pa, mul(ba, clamp(dot(pa, ba) / bb)))) - r;
  };
}

function cappedCone(halfH: number, r1: number, r2: number) {
  const k1x = r2, k1y = halfH, k2x = r2 - r1, k2y = 2 * halfH, k2 = k2x * k2x + k2y * k2y;
  return (p: V) => {
    const qx = Math.hypot(p[0], p[2]), qy = p[1];
    const cax = qx - Math.min(qx, qy < 0 ? r1 : r2), cay = Math.abs(qy) - halfH;
    const t = clamp(((k1x - qx) * k2x + (k1y - qy) * k2y) / k2);
    const cbx = qx - k1x + k2x * t, cby = qy - k1y + k2y * t;
    const s = cbx < 0 && cay < 0 ? -1 : 1;
    return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
  };
}

function sdTriangle(px: number, py: number, v: [number, number][]) {
  const [p0, p1, p2] = v;
  const e0 = [p1![0] - p0![0], p1![1] - p0![1]], e1 = [p2![0] - p1![0], p2![1] - p1![1]], e2 = [p0![0] - p2![0], p0![1] - p2![1]];
  const v0 = [px - p0![0], py - p0![1]], v1 = [px - p1![0], py - p1![1]], v2 = [px - p2![0], py - p2![1]];
  const proj = (w: number[], e: number[]) => {
    const t = clamp((w[0]! * e[0]! + w[1]! * e[1]!) / (e[0]! * e[0]! + e[1]! * e[1]!));
    const dx = w[0]! - e[0]! * t, dy = w[1]! - e[1]! * t;
    return dx * dx + dy * dy;
  };
  const s = Math.sign(e0[0]! * e2[1]! - e0[1]! * e2[0]!);
  const d0 = proj(v0, e0), d1 = proj(v1, e1), d2 = proj(v2, e2);
  const c0 = s * (v0[0]! * e0[1]! - v0[1]! * e0[0]!), c1 = s * (v1[0]! * e1[1]! - v1[1]! * e1[0]!), c2 = s * (v2[0]! * e2[1]! - v2[1]! * e2[0]!);
  return -Math.sqrt(Math.min(d0, d1, d2)) * Math.sign(Math.min(c0, c1, c2));
}

function extrude(d2: number, z: number, halfDepth: number) {
  const wy = Math.abs(z) - halfDepth;
  return Math.min(Math.max(d2, wy), 0) + Math.hypot(Math.max(d2, 0), Math.max(wy, 0));
}

function pyramidUnit(h: number) {
  const m2 = h * h + 0.25;
  return (p: V) => {
    let px = Math.abs(p[0]), pz = Math.abs(p[2]);
    const py = p[1];
    if (py < 0) return Math.hypot(Math.max(px - 0.5, 0), Math.max(pz - 0.5, 0), py);
    if (pz > px) [px, pz] = [pz, px];
    px -= 0.5;
    pz -= 0.5;
    const qx = pz, qy = h * py - 0.5 * px, qz = h * px + 0.5 * py;
    const s = Math.max(-qx, 0), t = clamp((qy - 0.5 * pz) / (m2 + 0.25));
    const a = m2 * (qx + s) * (qx + s) + qy * qy;
    const b = m2 * (qx + 0.5 * t) * (qx + 0.5 * t) + (qy - m2 * t) * (qy - m2 * t);
    const d2 = Math.min(qy, -qx * m2 - qy * 0.5) > 0 ? 0 : Math.min(a, b);
    return Math.max(Math.sqrt((d2 + qz * qz) / m2) * Math.sign(Math.max(qz, -py)), -py);
  };
}

function textSdf(g: Glyphs, size: number, depth: number) {
  const upp = size / (CAP_PX * PX_SCALE), bevel = Math.min(0.04 * size, depth / 4);
  return (p: V) => {
    const x = g.cx + p[0] / upp, y = g.cy - p[1] / upp;
    const cx = clamp(x, 0, g.w - 1), cy = clamp(y, 0, g.h - 1);
    const out = Math.hypot(x - cx, y - cy);
    const flat = out > 0 ? Math.max(out, sampleBilinear(g, g.sd, cx, cy) - out) : sampleBilinear(g, g.sd, x, y);
    const d2 = flat * upp + bevel, dz = Math.abs(p[2]) - depth / 2 + bevel;
    return Math.min(Math.max(d2, dz), 0) + Math.hypot(Math.max(d2, 0), Math.max(dz, 0)) - bevel;
  };
}

function primitive(n: Extract<Node, { kind: "sphere" | "ellipsoid" | "box" | "cylinder" | "cone" | "capsule" | "torus" | "wedge" | "pyramid" | "text" }>, ctx: Ctx): { d: (p: V) => number; box: Box } {
  switch (n.kind) {
    case "sphere":
      return { d: (p) => len(p) - n.r, box: sym(n.r, n.r, n.r) };
    case "ellipsoid": {
      const [rx, ry, rz] = n.radii, rmin = Math.min(rx, ry, rz);
      return {
        d: (p) => {
          const k0 = Math.hypot(p[0] / rx, p[1] / ry, p[2] / rz), k1 = Math.hypot(p[0] / (rx * rx), p[1] / (ry * ry), p[2] / (rz * rz));
          return k1 === 0 ? -rmin : (k0 * (k0 - 1)) / k1;
        },
        box: sym(rx, ry, rz),
      };
    }
    case "box": {
      const r = n.round, b: V = [n.size[0] / 2 - r, n.size[1] / 2 - r, n.size[2] / 2 - r];
      return {
        d: (p) => {
          const qx = Math.abs(p[0]) - b[0], qy = Math.abs(p[1]) - b[1], qz = Math.abs(p[2]) - b[2];
          return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
        },
        box: sym(n.size[0] / 2, n.size[1] / 2, n.size[2] / 2),
      };
    }
    case "cylinder": {
      const r = n.round, rad = n.r - r, half = n.h / 2 - r;
      return {
        d: (p) => {
          const dx = Math.hypot(p[0], p[2]) - rad, dy = Math.abs(p[1]) - half;
          return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - r;
        },
        box: sym(n.r, n.h / 2, n.r),
      };
    }
    case "cone": {
      const R = Math.max(n.r, n.top);
      return { d: cappedCone(n.h / 2, n.r, n.top), box: sym(R, n.h / 2, R) };
    }
    case "capsule": {
      const a = toV(n.from), b = toV(n.to);
      return {
        d: n.r === n.r2 ? segment(a, b, n.r) : roundCone(a, b, n.r, n.r2),
        box: joinBoxes([boxOf(sub(a, [n.r, n.r, n.r]), add(a, [n.r, n.r, n.r])), boxOf(sub(b, [n.r2, n.r2, n.r2]), add(b, [n.r2, n.r2, n.r2]))]),
      };
    }
    case "torus":
      return { d: (p) => Math.hypot(Math.hypot(p[0], p[2]) - n.R, p[1]) - n.r, box: sym(n.R + n.r, n.r, n.R + n.r) };
    case "wedge": {
      const [w, h, d] = n.size;
      const tri: [number, number][] = [[-w / 2, -h / 2], [w / 2, -h / 2], [0, h / 2]];
      return { d: (p) => extrude(sdTriangle(p[0], p[1], tri), p[2], d / 2), box: sym(w / 2, h / 2, d / 2) };
    }
    case "pyramid": {
      const unit = pyramidUnit(n.h / n.base), s = n.base;
      return { d: (p) => unit([p[0] / s, (p[1] + n.h / 2) / s, p[2] / s]) * s, box: sym(s / 2, n.h / 2, s / 2) };
    }
    case "text": {
      const g = ctx.texts.get(n.text);
      if (!g) throw new Error(`text3d: ${JSON.stringify(n.text)} was not prepared`);
      const upp = n.size / (CAP_PX * PX_SCALE);
      return { d: textSdf(g, n.size, n.depth), box: sym(g.halfW * upp, g.halfH * upp, n.depth / 2) };
    }
  }
}

function compile(n: Node, ctx: Ctx): Solid {
  switch (n.kind) {
    case "union": {
      const kids = n.kids.map((k) => compile(k, ctx));
      if (kids.length === 1) return kids[0]!;
      return {
        d: (p) => {
          let best = Infinity;
          for (const k of kids) {
            if (boxDist(k.box, p) >= best) continue;
            const v = k.d(p);
            if (v < best) best = v;
          }
          return best;
        },
        leaf: (p) => nearest(kids, p).leaf(p),
        box: joinBoxes(kids.map((k) => k.box)),
      };
    }
    case "smooth": {
      const group = { ...ctx, id: ctx.id ?? ++ctx.next.id };
      const kids = n.kids.map((k) => compile(k, group));
      return {
        d: (p) => {
          let d = kids[0]!.d(p);
          for (let i = 1; i < kids.length; i++) d = smin(d, kids[i]!.d(p), n.k);
          return d;
        },
        leaf: (p) => nearest(kids, p).leaf(p),
        box: grow(joinBoxes(kids.map((k) => k.box)), n.k / 2),
      };
    }
    case "subtract": {
      const base = compile(n.base, ctx), cutters = n.cutters.map((k) => compile(k, ctx));
      return {
        d: (p) => {
          let d = base.d(p);
          for (const c of cutters) d = Math.max(d, -c.d(p));
          return d;
        },
        leaf: (p) => {
          const b = base.d(p);
          let cut: Solid | null = null, worst = b;
          for (const c of cutters) {
            const v = -c.d(p);
            if (v > worst) { worst = v; cut = c; }
          }
          const bl = base.leaf(p);
          if (!cut) return bl;
          const cl = cut.leaf(p);
          return { id: cl.id, tone: cl.tone ?? bl.tone };
        },
        box: base.box,
      };
    }
    case "intersect": {
      const kids = n.kids.map((k) => compile(k, ctx));
      const lo: V = [Math.max(...kids.map((k) => k.box.lo[0])), Math.max(...kids.map((k) => k.box.lo[1])), Math.max(...kids.map((k) => k.box.lo[2]))];
      const hi: V = [Math.min(...kids.map((k) => k.box.hi[0])), Math.min(...kids.map((k) => k.box.hi[1])), Math.min(...kids.map((k) => k.box.hi[2]))];
      return {
        d: (p) => kids.reduce((acc, k) => Math.max(acc, k.d(p)), -Infinity),
        leaf: (p) => kids.reduce((a, b) => (b.d(p) > a.d(p) ? b : a)).leaf(p),
        box: { lo, hi },
      };
    }
    case "move": {
      const by = toV(n.by), kid = compile(n.kid, ctx);
      return { d: (p) => kid.d(sub(p, by)), leaf: (p) => kid.leaf(sub(p, by)), box: boxOf(add(kid.box.lo, by), add(kid.box.hi, by)) };
    }
    case "rotate": {
      const m = rotation(n.deg), kid = compile(n.kid, ctx);
      return { d: (p) => kid.d(applyT(m, p)), leaf: (p) => kid.leaf(applyT(m, p)), box: boxAround(corners(kid.box).map((c) => apply(m, c))) };
    }
    case "scale": {
      const s = n.s, kid = compile(n.kid, ctx);
      return { d: (p) => kid.d(mul(p, 1 / s)) * s, leaf: (p) => kid.leaf(mul(p, 1 / s)), box: boxOf(mul(kid.box.lo, s), mul(kid.box.hi, s)) };
    }
    case "tone":
      return compile(n.kid, { ...ctx, tone: n.t });
    case "mirror": {
      const kid = compile(n.kid, ctx), flip = (p: V): V => [-p[0], p[1], p[2]];
      return {
        d: (p) => Math.min(kid.d(p), kid.d(flip(p))),
        leaf: (p) => (kid.d(p) <= kid.d(flip(p)) ? kid.leaf(p) : kid.leaf(flip(p))),
        box: joinBoxes([kid.box, boxOf([-kid.box.hi[0], kid.box.lo[1], kid.box.lo[2]], [-kid.box.lo[0], kid.box.hi[1], kid.box.hi[2]])]),
      };
    }
    default: {
      const { d, box } = primitive(n, ctx);
      const leaf: Leaf = { id: ctx.id ?? ++ctx.next.id, tone: ctx.tone };
      return { d, leaf: () => leaf, box };
    }
  }
}

function nearest(kids: Solid[], p: V): Solid {
  let best = kids[0]!, bd = Infinity;
  for (const k of kids) {
    const v = k.d(p);
    if (v < bd) { bd = v; best = k; }
  }
  return best;
}

const grow = (b: Box, by: number): Box => boxOf(sub(b.lo, [by, by, by]), add(b.hi, [by, by, by]));

export type Framing = { center: V; scale: number; extent: Box };

const SAMPLES = 40, FILL = 0.88;

export function frame(solid: Solid, grid: Grid): Framing {
  const { lo, hi } = solid.box;
  if (!(lo[0] <= hi[0] && lo[1] <= hi[1] && lo[2] <= hi[2])) throw new Error("scene is empty: the parts do not overlap where they are intersected");
  const step: V = [(hi[0] - lo[0]) / SAMPLES, (hi[1] - lo[1]) / SAMPLES, (hi[2] - lo[2]) / SAMPLES];
  const reach = len(step) / 2;
  const hits: V[] = [];
  for (let i = 0; i <= SAMPLES; i++)
    for (let j = 0; j <= SAMPLES; j++)
      for (let k = 0; k <= SAMPLES; k++) {
        const p: V = [lo[0] + i * step[0], lo[1] + j * step[1], lo[2] + k * step[2]];
        if (solid.d(p) <= reach) hits.push(p);
      }
  if (hits.length === 0) throw new Error("scene is empty: nothing solid is left to draw (did a subtract or intersect remove everything?)");
  const extent = boxAround(hits);
  const center: V = [(extent.lo[0] + extent.hi[0]) / 2, (extent.lo[1] + extent.hi[1]) / 2, (extent.lo[2] + extent.hi[2]) / 2];
  const aspect = (grid.cols * grid.sx) / (grid.rows * grid.sy);
  const pts = corners(extent);
  const fits = (s: number) =>
    pts.every((c) => {
      const x = (c[0] - center[0]) * s, y = (c[1] - center[1]) * s, depth = -(c[2] - center[2]) * s - CAMERA_Z;
      return depth > 1.5 && Math.abs(x / (depth * FOCAL)) <= aspect * FILL && Math.abs(y / (depth * FOCAL)) <= FILL;
    });
  let a = -30, b = 30;
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2;
    if (fits(Math.exp(m))) a = m;
    else b = m;
  }
  return { center, scale: Math.exp(a), extent };
}

const LIGHT_AT: Record<Light, V> = {
  "upper-left": LIGHT,
  "upper-right": [-LIGHT[0], LIGHT[1], LIGHT[2]],
  top: [0, 5, -1.5],
  front: [-0.8, 1.2, -5.5],
};

const EPS = 1e-3, STEP = 0.8;

export function march(solid: Solid, fr: Framing, light: Light, grid: Grid): Field {
  const { center: c, scale: s } = fr;
  const toScene = (p: V): V => [p[0] / s + c[0], p[1] / s + c[1], -p[2] / s + c[2]];
  const sdfAt = (p: V) => solid.d(toScene(p)) * s;
  const LP = LIGHT_AT[light];
  const blo: V = [(fr.extent.lo[0] - c[0]) * s - 0.05, (fr.extent.lo[1] - c[1]) * s - 0.05, -(fr.extent.hi[2] - c[2]) * s - 0.05];
  const bhi: V = [(fr.extent.hi[0] - c[0]) * s + 0.05, (fr.extent.hi[1] - c[1]) * s + 0.05, -(fr.extent.lo[2] - c[2]) * s + 0.05];
  const f = emptyField(grid);
  const ro: V = [0, 0, CAMERA_Z];
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      const rd = norm([screenU(f, x) * FOCAL, screenV(f, y) * FOCAL, 1]);
      let t0 = 0, t1 = Infinity;
      for (let a = 0; a < 3; a++) {
        const inv = 1 / rd[a]!, ta = (blo[a]! - ro[a]!) * inv, tb = (bhi[a]! - ro[a]!) * inv;
        t0 = Math.max(t0, Math.min(ta, tb));
        t1 = Math.min(t1, Math.max(ta, tb));
      }
      if (t0 > t1) continue;
      let t = t0, hit = false;
      for (let i = 0; i < 240 && t <= t1; i++) {
        const d = sdfAt(add(ro, mul(rd, t)));
        if (d < EPS) { hit = true; break; }
        t += d * STEP;
      }
      if (!hit) continue;
      const i = y * f.w + x;
      const p = add(ro, mul(rd, t));
      const e = 1e-3;
      const n = norm([
        sdfAt([p[0] + e, p[1], p[2]]) - sdfAt([p[0] - e, p[1], p[2]]),
        sdfAt([p[0], p[1] + e, p[2]]) - sdfAt([p[0], p[1] - e, p[2]]),
        sdfAt([p[0], p[1], p[2] + e]) - sdfAt([p[0], p[1], p[2] - e]),
      ]);
      const toLight = sub(LP, p), l = norm(toLight), fall = clamp(5.5 / len(toLight), 0, 1.2);
      let sh = 1, st = 0.03;
      const so = add(p, mul(n, 0.01));
      for (let k = 0; k < 48 && st < 6; k++) {
        const hh = sdfAt(add(so, mul(l, st)));
        if (hh < 1e-4) { sh = 0; break; }
        sh = Math.min(sh, (10 * hh) / st);
        st += clamp(hh, 0.01, 0.2);
      }
      let occ = 0;
      for (let k = 1; k <= 5; k++) occ += (0.06 * k - sdfAt(add(p, mul(n, 0.06 * k)))) / k;
      const ao = clamp(1 - 2.5 * occ);
      const leaf = solid.leaf(toScene(p));
      const albedo = 0.2 + 0.8 * (leaf.tone ?? 1);
      const diff = Math.max(0, dot(n, l)) * fall * clamp(sh);
      const spec = Math.pow(Math.max(0, dot(n, norm(sub(l, rd)))), 40) * (diff > 0 ? 1 : 0);
      const rim = Math.pow(1 - Math.abs(dot(n, rd)), 3);
      f.lum[i] = clamp((0.06 + 0.75 * diff * ao + 0.6 * spec * albedo + 0.12 * rim) * albedo);
      f.cover[i] = 1;
      f.depth[i] = t;
      f.normal[i * 3] = n[0];
      f.normal[i * 3 + 1] = n[1];
      f.normal[i * 3 + 2] = n[2];
      f.id[i] = (leaf.id % 250) + 1;
    }
  return f;
}

export async function solidOf(scene: Scene): Promise<Solid> {
  const root: Node = { kind: "union", kids: scene.parts.map((p) => p.node) };
  const texts = new Set<string>();
  textsIn(root, texts);
  return compile(root, { tone: null, id: null, next: { id: 0 }, texts: await loadTexts(texts) });
}

export type Drawn = { art: Art; field: Field; ms: { prepare: number; field: number; mapper: number } };

export async function drawScene(scene: Scene, cols = 64): Promise<Drawn> {
  const grid = gridFor("spaced", cols);
  const t0 = performance.now();
  const solid = await solidOf(scene);
  const fr = frame(solid, grid);
  const map = await hybridMatcher();
  const t1 = performance.now();
  const field = march(solid, fr, scene.light ?? "upper-left", grid);
  const t2 = performance.now();
  const art = map(field);
  const t3 = performance.now();
  return { art, field, ms: { prepare: t1 - t0, field: t2 - t1, mapper: t3 - t2 } };
}

export async function loadSceneFile(file: string): Promise<{ prompt: string; scene: Scene }> {
  const path = resolve(file);
  if (!existsSync(path)) throw new Error(`scene file not found: ${path}`);
  if (!/\.ts$/.test(path)) throw new Error(`scene file must be a .ts module, got ${path}`);
  const mod: unknown = await import(path);
  return parseSceneModule(mod, file);
}
