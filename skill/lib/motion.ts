import { colsOf, toneOf, type Picture, type Ready } from "./draw.ts";
import { lighting, type Lighting } from "./lights.ts";
import { CAMERA_Z, SURFACE, addEmission, emissionAlong, emission, emitterOf, emptyField, frameAround, gridFor, shadePoint, solidExtent, surfaceLum, type Field, type Framing, type Grid } from "./raymarch.ts";
import { corners, emitOnly, solidOf, withoutEmit, withoutGround, type Leaf, type Solid } from "./solid.ts";
import type { Node } from "./scene.ts";
import { glyphsOf, toned, type Tone } from "./tone.ts";
import { dot, norm, rotY, sub, type V } from "./vec.ts";

type Vertex = { p: V; n: V; leaf: Leaf };
export type Mesh = { verts: Vertex[]; tris: Uint32Array };

export const FRAMES = { min: 4, max: 120, initial: 24 };
const RESOLUTION = 90;

function gradient(solid: Solid, p: V, e: number): V {
  return norm([
    solid.d([p[0] + e, p[1], p[2]]) - solid.d([p[0] - e, p[1], p[2]]),
    solid.d([p[0], p[1] + e, p[2]]) - solid.d([p[0], p[1] - e, p[2]]),
    solid.d([p[0], p[1], p[2] + e]) - solid.d([p[0], p[1], p[2] - e]),
  ]);
}

export function meshOf(solid: Solid, lo: V, hi: V): Mesh {
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), h = span / RESOLUTION, pad = 2 * h;
  const o: V = [lo[0] - pad, lo[1] - pad, lo[2] - pad];
  const dim = (a: 0 | 1 | 2) => Math.ceil((hi[a] - lo[a] + 2 * pad) / h);
  const nx = dim(0), ny = dim(1), nz = dim(2);
  const vals = new Float32Array((nx + 1) * (ny + 1) * (nz + 1));
  const at = (x: number, y: number, z: number) => (z * (ny + 1) + y) * (nx + 1) + x;
  for (let z = 0; z <= nz; z++) for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) vals[at(x, y, z)] = solid.d([o[0] + x * h, o[1] + y * h, o[2] + z * h]);
  const verts: Vertex[] = [];
  const cellVert = new Int32Array(nx * ny * nz).fill(-1);
  const C: V[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const v = C.map(([a, b, c]) => vals[at(x + a, y + b, z + c)]!);
        let sx = 0, sy = 0, sz = 0, k = 0;
        for (const [e0, e1] of E) {
          const a = v[e0!]!, b = v[e1!]!;
          if (a < 0 === b < 0) continue;
          const t = a / (a - b), p0 = C[e0!]!, p1 = C[e1!]!;
          sx += p0[0] + (p1[0] - p0[0]) * t;
          sy += p0[1] + (p1[1] - p0[1]) * t;
          sz += p0[2] + (p1[2] - p0[2]) * t;
          k++;
        }
        if (k === 0) continue;
        const p: V = [o[0] + (x + sx / k) * h, o[1] + (y + sy / k) * h, o[2] + (z + sz / k) * h];
        cellVert[(z * ny + y) * nx + x] = verts.length;
        verts.push({ p, n: gradient(solid, p, h / 2), leaf: solid.leaf(p) });
      }
  const cv = (x: number, y: number, z: number) => (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? -1 : cellVert[(z * ny + y) * nx + x]!);
  const tris: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => {
    if (a >= 0 && b >= 0 && c >= 0 && d >= 0) tris.push(a, b, c, a, c, d);
  };
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const s0 = vals[at(x, y, z)]! < 0;
        if (y > 0 && z > 0 && s0 !== vals[at(x + 1, y, z)]! < 0) quad(cv(x, y - 1, z - 1), cv(x, y, z - 1), cv(x, y, z), cv(x, y - 1, z));
        if (x > 0 && z > 0 && s0 !== vals[at(x, y + 1, z)]! < 0) quad(cv(x - 1, y, z - 1), cv(x - 1, y, z), cv(x, y, z), cv(x, y, z - 1));
        if (x > 0 && y > 0 && s0 !== vals[at(x, y, z + 1)]! < 0) quad(cv(x - 1, y - 1, z), cv(x, y - 1, z), cv(x, y, z), cv(x - 1, y, z));
      }
  return { verts, tris: Uint32Array.from(tris) };
}

export function rasterize(mesh: Mesh, fr: Framing, grid: Grid, light: Lighting, angle: number, emitters: Solid | null = null): Field {
  const f = emptyField(grid), aspect = f.w / f.h, { center: c, scale: s } = fr;
  const cam = mesh.verts.map((v) => {
    const q = rotY(sub(v.p, c), angle), n = rotY(v.n, angle);
    const p: V = [q[0] * s, q[1] * s, -q[2] * s];
    const z = p[2] - CAMERA_Z;
    return { p, n: [n[0], n[1], -n[2]] satisfies V, x: ((p[0] / z / fr.focal / aspect + 1) / 2) * f.w, y: ((1 - p[1] / z / fr.focal) / 2) * f.h, z };
  });
  const ro: V = [0, 0, CAMERA_Z];
  for (let t = 0; t < mesh.tris.length; t += 3) {
    const ia = mesh.tris[t]!, ib = mesh.tris[t + 1]!, ic = mesh.tris[t + 2]!;
    const A = cam[ia]!, B = cam[ib]!, C = cam[ic]!;
    const area = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x))), x1 = Math.min(f.w - 1, Math.ceil(Math.max(A.x, B.x, C.x)));
    const y0 = Math.max(0, Math.floor(Math.min(A.y, B.y, C.y))), y1 = Math.min(f.h - 1, Math.ceil(Math.max(A.y, B.y, C.y)));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((B.x - px) * (C.y - py) - (C.x - px) * (B.y - py)) / area, w1 = ((C.x - px) * (A.y - py) - (A.x - px) * (C.y - py)) / area, w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const iz = w0 / A.z + w1 / B.z + w2 / C.z, z = 1 / iz, i = y * f.w + x;
        if (z >= f.depth[i]!) continue;
        const k = [w0 / A.z / iz, w1 / B.z / iz, w2 / C.z / iz] as const, vs = [A, B, C] as const;
        const mix = (pick: (v: (typeof cam)[number]) => V): V => {
          const a = pick(vs[0]), b = pick(vs[1]), d = pick(vs[2]);
          return [k[0] * a[0] + k[1] * b[0] + k[2] * d[0], k[0] * a[1] + k[1] * b[1] + k[2] * d[1], k[0] * a[2] + k[1] * b[2] + k[2] * d[2]];
        };
        const p = mix((v) => v.p), rd = norm(sub(p, ro));
        let n = norm(mix((v) => v.n));
        if (dot(n, rd) > 0) n = [-n[0], -n[1], -n[2]];
        const lead = mesh.verts[k[0] >= k[1] && k[0] >= k[2] ? ia : k[1] >= k[2] ? ib : ic]!.leaf;
        f.depth[i] = z;
        const facing = Math.max(0, -dot(n, rd));
        f.lum[i] = surfaceLum(light, shadePoint(n, p, rd, light, 1, 1), lead, facing);
        f.surface[i] = SURFACE[lead.surface];
        f.glow[i] = emission(lead.glow, facing);
        f.cover[i] = 1;
        f.normal[i * 3] = n[0];
        f.normal[i * 3 + 1] = n[1];
        f.normal[i * 3 + 2] = n[2];
        f.id[i] = (lead.id % 250) + 1;
      }
  }
  if (emitters) {
    const toScene = (p: V): V => {
      const q = rotY([p[0] / s, p[1] / s, -p[2] / s], -angle);
      return [q[0] + c[0], q[1] + c[1], q[2] + c[2]];
    };
    const toCamera = (p: V): V => {
      const q = rotY(sub(p, c), angle);
      return [q[0] * s, q[1] * s, -q[2] * s];
    };
    const glowing = emitterOf(emitters, toScene, toCamera, s);
    for (let y = 0; y < f.h; y++)
      for (let x = 0; x < f.w; x++) {
        const rd = norm([((x + 0.5) / f.w * 2 - 1) * aspect * fr.focal, -((y + 0.5) / f.h * 2 - 1) * fr.focal, 1]), i = y * f.w + x;
        addEmission(f, i, emissionAlong(glowing, ro, rd, f.depth[i]! === Infinity ? Infinity : f.depth[i]! / rd[2]));
      }
  }
  return f;
}

export function spin(scene: Ready, frames = FRAMES.initial, givenCols: number | null = null, given: Partial<Tone> = {}): Picture[] {
  if (scene.kind === "photo") throw new Error("motion: a photo cannot turn; motion works for scenes built from shapes");
  if (!Number.isInteger(frames) || frames < FRAMES.min || frames > FRAMES.max) throw new Error(`frames must be a whole number from ${FRAMES.min} to ${FRAMES.max}, got ${frames}`);
  const cols = colsOf(scene, givenCols);
  const tone = toneOf(scene, given);
  const nodes = [...scene.parts, ...scene.bleed].flatMap((p) => withoutGround(p.node) ?? []);
  const surfaces = nodes.flatMap((n) => withoutEmit(n) ?? []), glowing = nodes.map(emitOnly).filter((n): n is Node => n !== null);
  const grid = gridFor("glyphs", cols, scene.aspect), extent = solidExtent(solidOf(nodes)), solid = solidOf(surfaces), emitters = glowing.length ? solidOf(glowing) : null;
  const angles = Array.from({ length: frames }, (_, i) => (i / frames) * 2 * Math.PI);
  const mid: V = [(extent.lo[0] + extent.hi[0]) / 2, (extent.lo[1] + extent.hi[1]) / 2, (extent.lo[2] + extent.hi[2]) / 2];
  const swept = angles.flatMap((a) => corners(extent).map((p) => {
    const q = rotY(sub(p, mid), a);
    return [q[0] + mid[0], q[1] + mid[1], q[2] + mid[2]] satisfies V;
  }));
  const fr = frameAround(extent, grid, swept, extent, scene.fov), mesh: Mesh = surfaces.length ? meshOf(solid, extent.lo, extent.hi) : { verts: [], tris: new Uint32Array() }, light = toned(lighting(scene.light), tone);
  return angles.map((a) => ({ kind: "glyphs", modes: glyphsOf(rasterize(mesh, fr, grid, light, a, emitters), tone, scene.edges, light.ramp) }));
}
