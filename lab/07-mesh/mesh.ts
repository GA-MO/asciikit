import { emptyField, type Field } from "../core/field.ts";
import { CAMERA_Z, FOCAL, LIGHT, type Grid } from "../core/frame.ts";
import { clamp, cross, dot, len, norm, rotX, rotY, rotZ, sub, type V } from "../core/vec.ts";
import type { Shape } from "../06-sdf/sdf.ts";

export type Mesh = { pos: Float32Array; albedo: Float32Array; part: Uint8Array; tris: Uint32Array };

type Builder = { pos: number[]; albedo: number[]; part: number[]; tris: number[] };
const builder = (): Builder => ({ pos: [], albedo: [], part: [], tris: [] });
function vert(b: Builder, p: V, a = 1, part = 0): number {
  b.pos.push(p[0], p[1], p[2]);
  b.albedo.push(a);
  b.part.push(part);
  return b.pos.length / 3 - 1;
}
const done = (b: Builder): Mesh => ({ pos: Float32Array.from(b.pos), albedo: Float32Array.from(b.albedo), part: Uint8Array.from(b.part), tris: Uint32Array.from(b.tris) });

function grid2(b: Builder, nu: number, nv: number, at: (u: number, v: number) => V, part: number, wrapU: boolean, wrapV: boolean) {
  const base = b.pos.length / 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) vert(b, at(i / nu, j / nv), 1, part);
  const id = (i: number, j: number) => base + (wrapV ? j % nv : j) * (nu + 1) + (wrapU ? i % nu : i);
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) b.tris.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1));
}

export function torusLineMesh(): Mesh {
  const b = builder();
  const inv = (p: V) => rotX(rotZ(p, 0.35), -1.05);
  grid2(b, 96, 32, (u, v) => {
    const a = u * 2 * Math.PI, c = v * 2 * Math.PI, R = 1 + 0.32 * Math.cos(c);
    return inv([R * Math.cos(a), 0.32 * Math.sin(c), R * Math.sin(a)]);
  }, 0, true, true);
  const A: V = [-2.4, -1.9, 0.3], B: V = [2.4, 1.9, -0.3], axis = norm(sub(B, A));
  const s = norm(cross(axis, [0, 0, 1])), t = cross(axis, s);
  grid2(b, 8, 40, (u, v) => {
    const a = u * 2 * Math.PI;
    return [A[0] + (B[0] - A[0]) * v + 0.025 * (s[0] * Math.cos(a) + t[0] * Math.sin(a)), A[1] + (B[1] - A[1]) * v + 0.025 * (s[1] * Math.cos(a) + t[1] * Math.sin(a)), A[2] + (B[2] - A[2]) * v + 0.025 * (s[2] * Math.cos(a) + t[2] * Math.sin(a))];
  }, 1, true, false);
  return done(b);
}

export function sphereMesh(): Mesh {
  const b = builder();
  grid2(b, 48, 24, (u, v) => {
    const a = u * 2 * Math.PI, c = v * Math.PI;
    return [0.95 * Math.sin(c) * Math.cos(a), 0.95 * Math.cos(c), 0.95 * Math.sin(c) * Math.sin(a)];
  }, 0, true, false);
  return done(b);
}

export function cubeMesh(): Mesh {
  const b = builder();
  const inv = (p: V) => rotX(rotY(p, -0.62), -0.55);
  const s = 0.78;
  const faces: [V, V, V][] = [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
  ];
  for (const [n, a, c] of faces) {
    const corner = (x: number, y: number): V => inv([s * (n[0] + a[0] * x + c[0] * y), s * (n[1] + a[1] * x + c[1] * y), s * (n[2] + a[2] * x + c[2] * y)]);
    const i0 = vert(b, corner(-1, -1)), i1 = vert(b, corner(1, -1)), i2 = vert(b, corner(1, 1)), i3 = vert(b, corner(-1, 1));
    b.tris.push(i0, i1, i2, i0, i2, i3);
  }
  return done(b);
}

export function surfaceNets(shape: Shape, n: number, extent: number): Mesh {
  const N = n + 1, h = (2 * extent) / n;
  const sdf = (p: V) => {
    let d = Infinity;
    for (const part of shape.parts) d = Math.min(d, part(p));
    return d;
  };
  const vals = new Float32Array(N * N * N);
  const P = (i: number) => -extent + i * h;
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) vals[(z * N + y) * N + x] = sdf([P(x), P(y), P(z)]);
  const b = builder();
  const cellVert = new Int32Array(n * n * n).fill(-1);
  const corners: V[] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v = corners.map(([a, c, d]) => vals[((z + d) * N + y + c) * N + x + a]!);
        let sx = 0, sy = 0, sz = 0, k = 0;
        for (const [e0, e1] of edges) {
          const a = v[e0!]!, c = v[e1!]!;
          if (a < 0 === c < 0) continue;
          const t = a / (a - c), p0 = corners[e0!]!, p1 = corners[e1!]!;
          sx += p0[0] + (p1[0] - p0[0]) * t;
          sy += p0[1] + (p1[1] - p0[1]) * t;
          sz += p0[2] + (p1[2] - p0[2]) * t;
          k++;
        }
        if (k === 0) continue;
        const p: V = [P(x) + (sx / k) * h, P(y) + (sy / k) * h, P(z) + (sz / k) * h];
        cellVert[(z * n + y) * n + x] = vert(b, p, shape.albedo ? shape.albedo(p) : 1);
      }
  const cv = (x: number, y: number, z: number) => (x < 0 || y < 0 || z < 0 || x >= n || y >= n || z >= n ? -1 : cellVert[(z * n + y) * n + x]!);
  const quad = (a: number, c: number, d: number, e: number, flip: boolean) => {
    if (a < 0 || c < 0 || d < 0 || e < 0) return;
    if (flip) b.tris.push(a, d, c, a, e, d);
    else b.tris.push(a, c, d, a, d, e);
  };
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const s0 = vals[(z * N + y) * N + x]! < 0;
        if (y > 0 && z > 0 && s0 !== vals[(z * N + y) * N + x + 1]! < 0) quad(cv(x, y - 1, z - 1), cv(x, y, z - 1), cv(x, y, z), cv(x, y - 1, z), s0);
        if (x > 0 && z > 0 && s0 !== vals[(z * N + y + 1) * N + x]! < 0) quad(cv(x - 1, y, z - 1), cv(x - 1, y, z), cv(x, y, z), cv(x, y, z - 1), s0);
        if (x > 0 && y > 0 && s0 !== vals[((z + 1) * N + y) * N + x]! < 0) quad(cv(x - 1, y - 1, z), cv(x, y - 1, z), cv(x, y, z), cv(x - 1, y, z), s0);
      }
  return done(b);
}

export function toObj(m: Mesh): string {
  const lines: string[] = [];
  for (let i = 0; i < m.pos.length / 3; i++) {
    const a = m.albedo[i]!.toFixed(3);
    lines.push(`v ${m.pos[i * 3]!.toFixed(4)} ${m.pos[i * 3 + 1]!.toFixed(4)} ${m.pos[i * 3 + 2]!.toFixed(4)} ${a} ${a} ${m.part[i]}`);
  }
  for (let i = 0; i < m.tris.length; i += 3) lines.push(`f ${m.tris[i]! + 1} ${m.tris[i + 1]! + 1} ${m.tris[i + 2]! + 1}`);
  return lines.join("\n");
}

export function parseObj(text: string): Mesh {
  const b = builder();
  for (const [no, raw] of text.split("\n").entries()) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    const [tag, ...rest] = line.split(/\s+/);
    if (tag === "v") {
      const nums = rest.map(Number);
      if (nums.length < 3 || nums.some((x) => !Number.isFinite(x))) throw new Error(`OBJ line ${no + 1}: bad vertex "${line}"`);
      vert(b, [nums[0]!, nums[1]!, nums[2]!], nums[3] ?? 1, nums[5] ?? 0);
    } else if (tag === "f") {
      const idx = rest.map((t) => Number(t.split("/")[0]));
      const count = b.pos.length / 3;
      if (idx.length < 3 || idx.some((i) => !Number.isInteger(i) || i === 0 || Math.abs(i) > count)) throw new Error(`OBJ line ${no + 1}: bad face "${line}"`);
      const abs = idx.map((i) => (i < 0 ? count + i : i - 1));
      for (let k = 1; k + 1 < abs.length; k++) b.tris.push(abs[0]!, abs[k]!, abs[k + 1]!);
    }
  }
  if (b.tris.length === 0) throw new Error("OBJ has no faces");
  return done(b);
}

export function rasterize(m: Mesh, grid: Grid, shading: "smooth" | "flat", spin = 0): Field {
  const f = emptyField(grid);
  const nv = m.pos.length / 3;
  const P: V[] = [];
  for (let i = 0; i < nv; i++) {
    const p: V = [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!];
    P.push(spin === 0 ? p : rotY(p, -spin));
  }
  const vn: V[] = P.map(() => [0, 0, 0]);
  const fn: V[] = [];
  for (let t = 0; t < m.tris.length; t += 3) {
    const a = m.tris[t]!, b = m.tris[t + 1]!, c = m.tris[t + 2]!;
    const n = cross(sub(P[b]!, P[a]!), sub(P[c]!, P[a]!));
    fn.push(norm(n));
    for (const i of [a, b, c]) {
      const v = vn[i]!;
      v[0] += n[0];
      v[1] += n[1];
      v[2] += n[2];
    }
  }
  const aspect = f.w / f.h;
  const scr = P.map((p) => {
    const z = p[2] - CAMERA_Z;
    return { x: ((p[0] / z / FOCAL / aspect + 1) / 2) * f.w, y: ((1 - p[1] / z / FOCAL) / 2) * f.h, z };
  });
  const ro: V = [0, 0, CAMERA_Z];
  const plain = m.albedo.every((a) => a === 1);
  for (let t = 0, tri = 0; t < m.tris.length; t += 3, tri++) {
    const ia = m.tris[t]!, ib = m.tris[t + 1]!, ic = m.tris[t + 2]!;
    const A = scr[ia]!, B = scr[ib]!, C = scr[ic]!;
    const area = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x))), x1 = Math.min(f.w - 1, Math.ceil(Math.max(A.x, B.x, C.x)));
    const y0 = Math.max(0, Math.floor(Math.min(A.y, B.y, C.y))), y1 = Math.min(f.h - 1, Math.ceil(Math.max(A.y, B.y, C.y)));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((B.x - px) * (C.y - py) - (C.x - px) * (B.y - py)) / area;
        const w1 = ((C.x - px) * (A.y - py) - (A.x - px) * (C.y - py)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        const iz = w0 / A.z + w1 / B.z + w2 / C.z, z = 1 / iz;
        const i = y * f.w + x;
        if (z >= f.depth[i]!) continue;
        const k0 = w0 / A.z / iz, k1 = w1 / B.z / iz, k2 = w2 / C.z / iz;
        const pa = P[ia]!, pb = P[ib]!, pc = P[ic]!, na = vn[ia]!, nb = vn[ib]!, nc = vn[ic]!;
        const p: V = [k0 * pa[0] + k1 * pb[0] + k2 * pc[0], k0 * pa[1] + k1 * pb[1] + k2 * pc[1], k0 * pa[2] + k1 * pb[2] + k2 * pc[2]];
        let n: V = shading === "flat" ? fn[tri]! : norm([k0 * na[0] + k1 * nb[0] + k2 * nc[0], k0 * na[1] + k1 * nb[1] + k2 * nc[1], k0 * na[2] + k1 * nb[2] + k2 * nc[2]]);
        const rd = norm(sub(p, ro));
        if (dot(n, rd) > 0) n = [-n[0], -n[1], -n[2]];
        const toLight = sub(LIGHT, p), l = norm(toLight);
        const diff = Math.max(0, dot(n, l)) * clamp(5.5 / len(toLight), 0, 1.2);
        const spec = Math.pow(Math.max(0, dot(n, norm(sub(l, rd)))), 40) * (diff > 0 ? 1 : 0);
        const rim = Math.pow(1 - Math.abs(dot(n, rd)), 3);
        const albedo = plain ? 1 : 0.25 + 0.75 * (k0 * m.albedo[ia]! + k1 * m.albedo[ib]! + k2 * m.albedo[ic]!);
        f.depth[i] = z;
        f.lum[i] = clamp((0.06 + 0.75 * diff + 0.6 * spec + 0.12 * rim) * albedo);
        f.cover[i] = 1;
        f.normal[i * 3] = n[0];
        f.normal[i * 3 + 1] = n[1];
        f.normal[i * 3 + 2] = n[2];
        f.id[i] = m.part[ia]! + 1;
      }
  }
  return f;
}
