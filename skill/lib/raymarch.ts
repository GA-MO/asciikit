import type { Lighting } from "./lights.ts";
import { boxAround, corners, type Box, type Leaf, type Solid, type Surface } from "./solid.ts";
import { add, clamp, dot, len, mul, norm, sub, type V } from "./vec.ts";

export type Grid = { cols: number; rows: number; sx: number; sy: number };

export type Field = Grid & {
  w: number;
  h: number;
  lum: Float32Array;
  cover: Float32Array;
  depth: Float32Array;
  normal: Float32Array;
  glow: Float32Array;
  id: Uint8Array;
  surface: Uint8Array;
  shade: Float32Array;
};

export const SURFACE: Record<Surface, number> = { solid: 1, glass: 2, ground: 3 };

export const CAMERA_Z = -5;
export const FOCAL = 0.3;
export const FRAME_ASPECT = 1.425;

export const LOOKS = {
  glyphs: { advance: 0.602, spacing: 0.3, line: 1.125, sx: 8, sy: 10 },
  blocks: { advance: 0.602, spacing: 0, line: 1, sx: 6, sy: 10 },
} as const;

export type LookId = keyof typeof LOOKS;

export const cellWidth = (look: LookId) => LOOKS[look].advance + LOOKS[look].spacing;

export function gridFor(look: LookId, cols: number, aspect = FRAME_ASPECT): Grid {
  const l = LOOKS[look];
  return { cols, rows: Math.max(4, Math.round((cols * cellWidth(look)) / (l.line * aspect))), sx: l.sx, sy: l.sy };
}

export function emptyField(grid: Grid): Field {
  const w = grid.cols * grid.sx, h = grid.rows * grid.sy, n = w * h;
  return { ...grid, w, h, lum: new Float32Array(n), cover: new Float32Array(n), depth: new Float32Array(n).fill(Infinity), normal: new Float32Array(n * 3), glow: new Float32Array(n), id: new Uint8Array(n), surface: new Uint8Array(n), shade: new Float32Array(n) };
}

const screenU = (f: { w: number; h: number }, x: number) => ((x + 0.5) / f.w * 2 - 1) * (f.w / f.h);
const screenV = (f: { h: number }, y: number) => -((y + 0.5) / f.h * 2 - 1);

export type Framing = { center: V; scale: number; extent: Box };

const SAMPLES = 40, FILL = 0.88;

export function solidPoints(solid: Solid): V[] {
  const { lo, hi } = solid.box;
  if (!(lo[0] <= hi[0] && lo[1] <= hi[1] && lo[2] <= hi[2])) throw new Error("scene is empty: the parts do not overlap where they are intersected");
  const step: V = [(hi[0] - lo[0]) / SAMPLES, (hi[1] - lo[1]) / SAMPLES, (hi[2] - lo[2]) / SAMPLES];
  const reach = len(step) / 2;
  const hits: V[] = [];
  for (let i = 0; i <= SAMPLES; i++)
    for (let j = 0; j <= SAMPLES; j++)
      for (let k = 0; k <= SAMPLES; k++) {
        const p: V = [lo[0] + i * step[0], lo[1] + j * step[1], lo[2] + k * step[2]];
        if (Math.abs(solid.d(p)) <= reach) hits.push(p);
      }
  if (hits.length === 0) throw new Error("scene is empty: nothing solid is left to draw (did a subtract or intersect remove everything?)");
  return hits;
}

export const solidExtent = (solid: Solid): Box => boxAround(solidPoints(solid));

export function frameAround(extent: Box, grid: Grid, around: V[] = corners(extent), bounds: Box = extent): Framing {
  const center: V = [(extent.lo[0] + extent.hi[0]) / 2, (extent.lo[1] + extent.hi[1]) / 2, (extent.lo[2] + extent.hi[2]) / 2];
  const aspect = (grid.cols * grid.sx) / (grid.rows * grid.sy);
  const fits = (s: number) =>
    around.every((c) => {
      const x = (c[0] - center[0]) * s, y = (c[1] - center[1]) * s, depth = -(c[2] - center[2]) * s - CAMERA_Z;
      return depth > 1.5 && Math.abs(x / (depth * FOCAL)) <= aspect * FILL && Math.abs(y / (depth * FOCAL)) <= FILL;
    });
  let a = -30, b = 30;
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2;
    if (fits(Math.exp(m))) a = m;
    else b = m;
  }
  return { center, scale: Math.exp(a), extent: bounds };
}

const EPS = 1e-3, STEP = 0.8;

export function shadePoint(n: V, p: V, rd: V, light: Lighting, shadow: number, ao: number): { diff: number; spec: number; rim: number } {
  const toLight = sub(light.at, p);
  const l = light.kind === "directional" ? norm(light.at) : norm(toLight);
  const fall = light.kind === "directional" ? 1 : clamp(light.falloff / len(toLight), 0, 1.2);
  const diff = Math.max(0, dot(n, l)) * fall * clamp(shadow);
  const spec = Math.pow(Math.max(0, dot(n, norm(sub(l, rd)))), light.specPow) * (diff > 0 ? 1 : 0);
  const rim = Math.pow(1 - Math.abs(dot(n, rd)), 3);
  return { diff: diff * ao, spec, rim };
}

export const emission = (glow: number, facing: number) => glow * (0.35 + 0.65 * facing);

const GLASS = { base: 0.04, edge: 0.9, edgePow: 2, spec: 1.5, shadow: 0.5 };
const GROUND = { albedo: 0.1 };

export function surfaceLum(light: Lighting, s: { diff: number; spec: number; rim: number }, leaf: Pick<Leaf, "tone" | "glow" | "surface" | "fade">, facing: number): number {
  if (leaf.surface === "glass") return Math.max(clamp(GLASS.base + GLASS.edge * Math.pow(1 - facing, GLASS.edgePow) + GLASS.spec * light.spec * s.spec), emission(leaf.glow, facing));
  const albedo = 0.2 + 0.8 * (leaf.tone ?? 1);
  const lit = clamp((light.ambient + light.diffuse * s.diff + light.spec * s.spec * albedo + light.rim * s.rim) * albedo);
  if (leaf.surface === "ground") return lit * GROUND.albedo * leaf.fade;
  return Math.max(lit, emission(leaf.glow, facing));
}

export function march(solid: Solid, fr: Framing, light: Lighting, grid: Grid, opaque: Solid | null = solid): Field {
  const { center: c, scale: s } = fr;
  const toScene = (p: V): V => [p[0] / s + c[0], p[1] / s + c[1], -p[2] / s + c[2]];
  const sdfAt = (p: V) => solid.d(toScene(p)) * s;
  const blockerAt = (p: V) => (opaque ? opaque.d(toScene(p)) * s : Infinity);
  const softShadow = (o: V, l: V, at: (p: V) => number) => {
    let sh = 1, st = 0.03;
    for (let k = 0; k < 48 && st < 6; k++) {
      const hh = at(add(o, mul(l, st)));
      if (hh < 1e-4) return 0;
      sh = Math.min(sh, (10 * hh) / st);
      st += clamp(hh, 0.01, 0.2);
    }
    return sh;
  };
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
        if (d < EPS) {
          hit = true;
          break;
        }
        t += d * STEP;
      }
      if (!hit) continue;
      const i = y * f.w + x, p = add(ro, mul(rd, t)), e = 1e-3;
      const n = norm([
        sdfAt([p[0] + e, p[1], p[2]]) - sdfAt([p[0] - e, p[1], p[2]]),
        sdfAt([p[0], p[1] + e, p[2]]) - sdfAt([p[0], p[1] - e, p[2]]),
        sdfAt([p[0], p[1], p[2] + e]) - sdfAt([p[0], p[1], p[2] - e]),
      ]);
      const l = light.kind === "directional" ? norm(light.at) : norm(sub(light.at, p));
      const so = add(p, mul(n, 0.01));
      const sh = opaque === solid ? softShadow(so, l, sdfAt) : Math.min(softShadow(so, l, blockerAt), softShadow(so, l, sdfAt) > 0 ? 1 : GLASS.shadow);
      let occ = 0;
      for (let k = 1; k <= 5; k++) occ += (0.06 * k - sdfAt(add(p, mul(n, 0.06 * k)))) / k;
      const leaf = solid.leaf(toScene(p));
      const facing = Math.max(0, -dot(n, rd));
      f.lum[i] = surfaceLum(light, shadePoint(n, p, rd, light, sh, clamp(1 - 2.5 * occ)), leaf, facing);
      f.surface[i] = SURFACE[leaf.surface];
      if (leaf.surface === "ground" && dot(n, l) > 0.05) f.shade[i] = (1 - clamp(sh)) * leaf.fade;
      f.glow[i] = emission(leaf.glow, facing);
      f.cover[i] = 1;
      f.depth[i] = t;
      f.normal[i * 3] = n[0];
      f.normal[i * 3 + 1] = n[1];
      f.normal[i * 3 + 2] = n[2];
      f.id[i] = (leaf.id % 250) + 1;
    }
  return f;
}
