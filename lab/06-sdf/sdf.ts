import { emptyField, screenU, screenV, type Field } from "../core/field.ts";
import { CAMERA_Z, FOCAL, LIGHT, type Grid } from "../core/frame.ts";
import { rasterize, sampleBilinear, signedDistance, svgUrl, type Raster } from "../core/raster.ts";
import { add, clamp, dot, len, mul, norm, rotX, rotY, sub, type V } from "../core/vec.ts";
import { cutoutUrl } from "../09-photo/photo.ts";
import type { Scene, Sdf } from "../scenes.ts";

export type Shape = { parts: Sdf[]; albedo: ((p: V) => number) | null; step: number };

const PX = 500, PY = 351;
const WORLD = -CAMERA_Z * FOCAL;
const UNITS_PER_PX = (2 * WORLD) / PY;

function planeLookup(tilt: [number, number]) {
  return (p: V) => {
    const q = rotX(rotY(p, tilt[0]), tilt[1]);
    const u = q[0] / WORLD, v = q[1] / WORLD;
    return { q, x: ((u * PY) / PX + 1) * (PX / 2) - 0.5, y: (1 - v) * (PY / 2) - 0.5 };
  };
}

function inflated(r: Raster, sd: Float32Array, at: ReturnType<typeof planeLookup>): Shape {
  let lo = 1, hi = 0;
  for (let i = 0; i < r.lum.length; i++)
    if (r.alpha[i]! > 0.5) {
      lo = Math.min(lo, r.lum[i]!);
      hi = Math.max(hi, r.lum[i]!);
    }
  return {
    step: 0.45,
    albedo: (p) => {
      const { x, y } = at(p);
      return clamp((sampleBilinear(r, r.lum, x, y) - lo) / (hi - lo || 1));
    },
    parts: [
      (p) => {
        const { q, x, y } = at(p);
        const sdist = sampleBilinear(r, sd, x, y, 60);
        const thick = 0.32 * Math.sqrt(clamp((-sdist * UNITS_PER_PX) / 0.3));
        return Math.max(sdist * UNITS_PER_PX, Math.abs(q[2]) - thick);
      },
    ],
  };
}

const inflatedCache = new Map<string, Shape>();

export async function inflatedShape(key: string, imageUrl: string, tilt: [number, number]): Promise<Shape> {
  const hit = inflatedCache.get(key);
  if (hit) return hit;
  const r = (await rasterize([{ key: `${key}-inflate`, src: imageUrl, fit: "contain" }], PX, PY)).get(`${key}-inflate`)!;
  const shape = inflated(r, signedDistance(r), planeLookup(tilt));
  inflatedCache.set(key, shape);
  return shape;
}

const cache = new Map<string, Shape>();

export async function shapeOf(scene: Scene): Promise<Shape> {
  const hit = cache.get(scene.id);
  if (hit) return hit;
  let shape: Shape;
  if (scene.kind === "solid") shape = { parts: scene.parts, albedo: null, step: 0.9 };
  else {
    const src = scene.kind === "flat" ? svgUrl(scene.drawing) : await cutoutUrl(scene.source);
    const r = (await rasterize([{ key: `${scene.id}-mask`, src, fit: scene.kind === "flat" ? "fill" : "contain" }], PX, PY)).get(`${scene.id}-mask`)!;
    const sd = signedDistance(r);
    const at = planeLookup(scene.tilt);
    if (scene.kind === "flat") {
      const depth = scene.depth, bevel = 0.035;
      shape = {
        step: 0.9,
        albedo: null,
        parts: [
          (p) => {
            const { q, x, y } = at(p);
            const d2 = sampleBilinear(r, sd, x, y, 60) * UNITS_PER_PX + bevel;
            const dz = Math.abs(q[2]) - depth + bevel;
            return Math.min(Math.max(d2, dz), 0) + Math.hypot(Math.max(d2, 0), Math.max(dz, 0)) - bevel;
          },
        ],
      };
    } else shape = inflated(r, sd, at);
  }
  cache.set(scene.id, shape);
  return shape;
}

const EPS = 1e-3;

export type Light = "point" | "directional";

export function renderSdf(shape: Shape, grid: Grid, spin = 0, light: Light = "point"): Field {
  const sdfAt = (p: V) => {
    const q = spin === 0 ? p : rotY(p, spin);
    let d = Infinity;
    for (const part of shape.parts) d = Math.min(d, part(q));
    return d;
  };
  const idAt = (p: V) => {
    const q = spin === 0 ? p : rotY(p, spin);
    let best = 0, d = Infinity;
    shape.parts.forEach((part, i) => {
      const v = part(q);
      if (v < d) { d = v; best = i; }
    });
    return best;
  };
  const f = emptyField(grid);
  const ro: V = [0, 0, CAMERA_Z];
  for (let y = 0; y < f.h; y++)
    for (let x = 0; x < f.w; x++) {
      const rd = norm([screenU(f, x) * FOCAL, screenV(f, y) * FOCAL, 1]);
      let t = 0, hit = false;
      for (let i = 0; i < 200; i++) {
        const d = sdfAt(add(ro, mul(rd, t)));
        if (d < EPS) { hit = true; break; }
        t += d * shape.step;
        if (t > 12) break;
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
      const toLight = sub(LIGHT, p);
      const l = light === "point" ? norm(toLight) : norm(LIGHT);
      const fall = light === "point" ? clamp(5.5 / len(toLight), 0, 1.2) : 1;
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
      const diff = Math.max(0, dot(n, l)) * fall * clamp(sh);
      const spec = Math.pow(Math.max(0, dot(n, norm(sub(l, rd)))), 40) * (diff > 0 ? 1 : 0);
      const rim = Math.pow(1 - Math.abs(dot(n, rd)), 3);
      const albedo = shape.albedo ? 0.25 + 0.75 * shape.albedo(spin === 0 ? p : rotY(p, spin)) : 1;
      f.lum[i] = clamp((0.06 + 0.75 * diff * ao + 0.6 * spec * albedo + 0.12 * rim) * albedo);
      f.cover[i] = 1;
      f.depth[i] = t;
      f.normal[i * 3] = n[0];
      f.normal[i * 3 + 1] = n[1];
      f.normal[i * 3 + 2] = n[2];
      f.id[i] = idAt(p) + 1;
    }
  return f;
}
