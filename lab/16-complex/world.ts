import { emptyField, screenU, screenV, type Field } from "../core/field.ts";
import type { Grid } from "../core/frame.ts";
import { add, clamp, cross, dot, len, mul, norm, sub, type V } from "../core/vec.ts";

export type Sdf = (p: V) => number;
export type Material = { kind: "matte" } | { kind: "glossy"; mirror: number } | { kind: "glass"; ior: number; absorb: number };
export type Thing = { sdf: Sdf; centre: V; radius: number; material: Material; albedo: number };
export type Camera = { eye: V; target: V; zoom: number };
export type Floor = { y: number; centre: [number, number]; radius: number };
export type World = { things: Thing[]; floor: Floor | null; camera: Camera; light: V };

export const MATTE: Material = { kind: "matte" };
export const GLOSSY: Material = { kind: "glossy", mirror: 0.35 };
export const GLASS: Material = { kind: "glass", ior: 1.5, absorb: 0.35 };

const EPS = 1e-3, FAR = 30, NEAR_BOUND = 0.3, FLOOR_ALBEDO = 0.09, AMBIENT = 0.15;
type Filter = "all" | "opaque" | "glass";

const reflect = (d: V, n: V): V => sub(d, mul(n, 2 * dot(d, n)));
function refract(d: V, n: V, eta: number): V | null {
  const c = -dot(n, d), k = 1 - eta * eta * (1 - c * c);
  return k < 0 ? null : add(mul(d, eta), mul(n, eta * c - Math.sqrt(k)));
}

export function makeRenderer(world: World) {
  const things = world.things, FLOOR = things.length;
  let lastId = -1;

  const dist = (p: V, filter: Filter = "all"): number => {
    let best = filter === "glass" || world.floor === null ? Infinity : p[1] - world.floor.y;
    lastId = best === Infinity ? -1 : FLOOR;
    for (let k = 0; k < things.length; k++) {
      const t = things[k]!;
      if (filter === "opaque" && t.material.kind === "glass") continue;
      if (filter === "glass" && t.material.kind !== "glass") continue;
      const bound = Math.hypot(p[0] - t.centre[0], p[1] - t.centre[1], p[2] - t.centre[2]) - t.radius;
      if (bound >= best) continue;
      const d = bound > NEAR_BOUND ? bound : t.sdf(p);
      if (d < best) {
        best = d;
        lastId = k;
      }
    }
    return best;
  };

  const march = (ro: V, rd: V): { t: number; id: number } | null => {
    let t = 0;
    for (let i = 0; i < 220 && t < FAR; i++) {
      const d = dist(add(ro, mul(rd, t)));
      if (d < EPS * (1 + t * 0.5)) return { t, id: lastId };
      t += d * 0.9;
    }
    return null;
  };

  const normalOf = (id: number, p: V): V => {
    if (id === FLOOR) return [0, 1, 0];
    const f = things[id]!.sdf, e = 1e-3;
    return norm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]);
  };

  const softShadow = (p: V, l: V, maxT: number, filter: Filter) => {
    let sh = 1, st = 0.02;
    for (let k = 0; k < 64 && st < maxT; k++) {
      const h = dist(add(p, mul(l, st)), filter);
      if (h < 1e-4) return 0;
      sh = Math.min(sh, (10 * h) / st);
      st += clamp(h, 0.01, 0.25);
    }
    return clamp(sh);
  };

  const hasGlass = things.some((t) => t.material.kind === "glass");
  const lightAt = (p: V, n: V) => {
    const toLight = sub(world.light, p), d = len(toLight), l = mul(toLight, 1 / d);
    const o = add(p, mul(n, 0.01));
    const opaque = softShadow(o, l, d, "opaque");
    const sh = hasGlass ? Math.min(opaque, 0.45 + 0.55 * softShadow(o, l, d, "glass")) : opaque;
    return { l, fall: clamp(5.5 / d, 0, 1.2), sh };
  };

  const occlusion = (p: V, n: V) => {
    let occ = 0;
    for (let k = 1; k <= 5; k++) occ += (0.06 * k - dist(add(p, mul(n, 0.06 * k)))) / k;
    return clamp(1 - 2.5 * occ);
  };

  const env = (rd: V) => 0.7 * clamp((rd[1] - 0.35) / 0.4);

  const exitThrough = (id: number, p: V, d: V) => {
    const f = things[id]!.sdf;
    let t = 0.01;
    for (let i = 0; i < 80; i++) {
      const h = -f(add(p, mul(d, t)));
      if (h < EPS) break;
      t += Math.max(h, 0.005);
    }
    return { q: add(p, mul(d, t)), path: t };
  };

  const shade = (ro: V, rd: V, hit: { t: number; id: number }, bounce: number): number => {
    const p = add(ro, mul(rd, hit.t));
    const n = normalOf(hit.id, p);
    const { l, fall, sh } = lightAt(p, n);
    const diff = Math.max(0, dot(n, l)) * fall * sh;
    if (hit.id === FLOOR) {
      const fl = world.floor!, r = Math.hypot(p[0] - fl.centre[0], p[2] - fl.centre[1]) / fl.radius;
      return FLOOR_ALBEDO * diff * occlusion(p, n) * clamp((1 - r) / 0.45);
    }
    const t = things[hit.id]!;
    const ao = occlusion(p, n);
    const spec = (power: number) => Math.pow(Math.max(0, dot(n, norm(sub(l, rd)))), power) * (diff > 0 ? sh : 0);
    const cos = Math.max(0, -dot(n, rd)), rim = Math.pow(1 - cos, 3);
    const m = t.material;
    if (m.kind === "matte") return clamp(AMBIENT + t.albedo * 0.8 * diff * ao + 0.1 * rim);
    const fres = 0.04 + 0.96 * Math.pow(1 - cos, 5);
    const r = reflect(rd, n);
    const mirrored = bounce > 0 ? radiance(add(p, mul(n, 0.01)), r, bounce - 1) : env(r);
    if (m.kind === "glossy") {
      const k = m.mirror + (1 - m.mirror) * fres;
      return clamp(AMBIENT + t.albedo * 0.6 * diff * ao * (1 - k) + k * mirrored + 0.9 * spec(60));
    }
    if (bounce === 0) return clamp(0.1 + 0.6 * rim + 0.8 * spec(80));
    const into = refract(rd, n, 1 / m.ior) ?? r;
    const { q, path } = exitThrough(hit.id, add(p, mul(n, -0.01)), into);
    const nq = normalOf(hit.id, q);
    const out = refract(into, mul(nq, -1), m.ior) ?? reflect(into, mul(nq, -1));
    const through = radiance(add(q, mul(out, 0.02)), out, bounce - 1) * Math.exp(-m.absorb * path);
    return clamp(fres * mirrored + (1 - fres) * (0.04 + 0.92 * through) + 0.12 * rim + spec(80));
  };

  const radiance = (ro: V, rd: V, bounce: number): number => {
    const hit = march(ro, rd);
    return hit ? shade(ro, rd, hit, bounce) : env(rd);
  };

  const cam = world.camera;
  const fwd = norm(sub(cam.target, cam.eye));
  const right = norm(cross([0, 1, 0], fwd));
  const up = cross(fwd, right);

  return (grid: Grid): Field => {
    const f = emptyField(grid);
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const u = screenU(f, x) * cam.zoom, v = screenV(f, y) * cam.zoom;
        const rd = norm(add(fwd, add(mul(right, u), mul(up, v))));
        const hit = march(cam.eye, rd);
        if (!hit) continue;
        const i = y * f.w + x;
        const lum = shade(cam.eye, rd, hit, 2);
        const p = add(cam.eye, mul(rd, hit.t));
        const n = normalOf(hit.id, p);
        const cover = hit.id === FLOOR && lum < 0.03 ? 0 : 1;
        if (cover === 0) continue;
        f.lum[i] = lum;
        f.cover[i] = cover;
        f.depth[i] = hit.t;
        f.normal[i * 3] = n[0];
        f.normal[i * 3 + 1] = n[1];
        f.normal[i * 3 + 2] = n[2];
        f.id[i] = hit.id + 1;
      }
    return f;
  };
}

export const renderWorld = (world: World, grid: Grid): Field => makeRenderer(world)(grid);
