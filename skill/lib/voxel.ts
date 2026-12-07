export type Grid3 = { n: readonly [number, number, number]; lo: readonly [number, number, number]; h: number; d: Float32Array };

function triDist(px: number, py: number, pz: number, t: Float64Array, o: number): number {
  const ax = t[o]!, ay = t[o + 1]!, az = t[o + 2]!, bx = t[o + 3]!, by = t[o + 4]!, bz = t[o + 5]!, cx = t[o + 6]!, cy = t[o + 7]!, cz = t[o + 8]!;
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const q = (x: number, y: number, z: number) => Math.hypot(px - x, py - y, pz - z);
  if (d1 <= 0 && d2 <= 0) return q(ax, ay, az);
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return q(bx, by, bz);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return q(ax + v * abx, ay + v * aby, az + v * abz);
  }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return q(cx, cy, cz);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return q(ax + w * acx, ay + w * acy, az + w * acz);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return q(bx + w * (cx - bx), by + w * (cy - by), bz + w * (cz - bz));
  }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  return q(ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w);
}

const BAND = 2, PAD = 4, DIAG = [1, Math.SQRT2, Math.sqrt(3)];

export function voxelize(tris: Float64Array, res: number, blur = 1): Grid3 {
  if (tris.length < 9 || tris.length % 9 !== 0) throw new Error("voxelize: needs whole triangles (9 numbers each)");
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i += 3)
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a]!, tris[i + a]!);
      hi[a] = Math.max(hi[a]!, tris[i + a]!);
    }
  const h = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) / res;
  for (let a = 0; a < 3; a++) lo[a] = lo[a]! - PAD * h;
  const nx = Math.ceil((hi[0]! - lo[0]!) / h) + PAD + 1, ny = Math.ceil((hi[1]! - lo[1]!) / h) + PAD + 1, nz = Math.ceil((hi[2]! - lo[2]!) / h) + PAD + 1;
  const n = [nx, ny, nz] as const, N = nx * ny * nz, at = (x: number, y: number, z: number) => (z * ny + y) * nx + x;
  const d = new Float32Array(N).fill(Infinity);
  for (let o = 0; o < tris.length; o += 9) {
    const g0 = [0, 1, 2].map((a) => Math.max(0, Math.floor((Math.min(tris[o + a]!, tris[o + 3 + a]!, tris[o + 6 + a]!) - lo[a]!) / h) - BAND));
    const g1 = [0, 1, 2].map((a) => Math.min(n[a]! - 1, Math.ceil((Math.max(tris[o + a]!, tris[o + 3 + a]!, tris[o + 6 + a]!) - lo[a]!) / h) + BAND));
    for (let z = g0[2]!; z <= g1[2]!; z++)
      for (let y = g0[1]!; y <= g1[1]!; y++)
        for (let x = g0[0]!; x <= g1[0]!; x++) {
          const i = at(x, y, z), v = triDist(lo[0]! + x * h, lo[1]! + y * h, lo[2]! + z * h, tris, o);
          if (v < d[i]!) d[i] = v;
        }
  }
  for (const s of [1, -1]) {
    const from = (m: number) => (s > 0 ? 0 : m - 1), to = (m: number) => (s > 0 ? m : -1);
    for (let z = from(nz); z !== to(nz); z += s)
      for (let y = from(ny); y !== to(ny); y += s)
        for (let x = from(nx); x !== to(nx); x += s) {
          let best = d[at(x, y, z)]!;
          for (let dz = -1; dz <= 0; dz++)
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) {
                if (dz === 0 && (dy > 0 || (dy === 0 && dx >= 0))) continue;
                const X = x + s * dx, Y = y + s * dy, Z = z + s * dz;
                if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
                const c = d[at(X, Y, Z)]! + h * DIAG[Math.abs(dx) + Math.abs(dy) + Math.abs(dz) - 1]!;
                if (c < best) best = c;
              }
          d[at(x, y, z)] = best;
        }
  }
  const votes = new Int8Array(N);
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3;
    const cross = new Map<number, number[]>();
    for (let o = 0; o < tris.length; o += 9) {
      const P = [0, 3, 6].map((k) => [tris[o + k]!, tris[o + k + 1]!, tris[o + k + 2]!]);
      const pu = P.map((p) => (p[u]! - lo[u]!) / h), pv = P.map((p) => (p[v]! - lo[v]!) / h);
      const area = (pu[1]! - pu[0]!) * (pv[2]! - pv[0]!) - (pu[2]! - pu[0]!) * (pv[1]! - pv[0]!);
      if (Math.abs(area) < 1e-12) continue;
      const sgn = Math.sign(area);
      for (let iv = Math.max(0, Math.floor(Math.min(...pv))); iv <= Math.min(n[v]! - 1, Math.ceil(Math.max(...pv))); iv++)
        for (let iu = Math.max(0, Math.floor(Math.min(...pu))); iu <= Math.min(n[u]! - 1, Math.ceil(Math.max(...pu))); iu++) {
          const cu = iu + 1e-4, cv = iv + 2e-4;
          const w0 = ((pu[1]! - cu) * (pv[2]! - cv) - (pu[2]! - cu) * (pv[1]! - cv)) / area;
          const w1 = ((pu[2]! - cu) * (pv[0]! - cv) - (pu[0]! - cu) * (pv[2]! - cv)) / area;
          const w2 = 1 - w0 - w1;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const depth = (w0 * P[0]![axis]! + w1 * P[1]![axis]! + w2 * P[2]![axis]! - lo[axis]!) / h;
          const key = iv * n[u]! + iu;
          const list = cross.get(key) ?? [];
          list.push(depth, sgn);
          cross.set(key, list);
        }
    }
    for (const [key, list] of cross) {
      const iu = key % n[u]!, iv = Math.floor(key / n[u]!);
      const pairs: [number, number][] = [];
      for (let k = 0; k < list.length; k += 2) pairs.push([list[k]!, list[k + 1]!]);
      pairs.sort((a, b) => a[0] - b[0]);
      let wind = 0, k = 0;
      const c = [0, 0, 0];
      c[u] = iu;
      c[v] = iv;
      for (let ia = 0; ia < n[axis]!; ia++) {
        while (k < pairs.length && pairs[k]![0] < ia) wind += pairs[k++]![1];
        if (wind === 0) continue;
        c[axis] = ia;
        votes[at(c[0]!, c[1]!, c[2]!)]!++;
      }
    }
  }
  for (let i = 0; i < N; i++) if (votes[i]! >= 2) d[i] = -d[i]!;
  let src = d;
  for (let pass = 0; pass < blur; pass++)
    for (let axis = 0; axis < 3; axis++) {
      const step = axis === 0 ? 1 : axis === 1 ? nx : nx * ny, dst = new Float32Array(src);
      for (let z = 1; z < nz - 1; z++)
        for (let y = 1; y < ny - 1; y++)
          for (let x = 1; x < nx - 1; x++) {
            const i = at(x, y, z);
            dst[i] = 0.25 * src[i - step]! + 0.5 * src[i]! + 0.25 * src[i + step]!;
          }
      src = dst;
    }
  return { n, lo: [lo[0]!, lo[1]!, lo[2]!], h, d: src };
}

export function gridDistance(g: Grid3, x: number, y: number, z: number): number {
  const { n, lo, h, d } = g;
  const fx = (x - lo[0]) / h, fy = (y - lo[1]) / h, fz = (z - lo[2]) / h;
  const cx = Math.min(Math.max(fx, 0), n[0] - 1.001), cy = Math.min(Math.max(fy, 0), n[1] - 1.001), cz = Math.min(Math.max(fz, 0), n[2] - 1.001);
  const out = Math.hypot(fx - cx, fy - cy, fz - cz) * h;
  const x0 = Math.floor(cx), y0 = Math.floor(cy), z0 = Math.floor(cz), tx = cx - x0, ty = cy - y0, tz = cz - z0;
  const i = (z0 * n[1] + y0) * n[0] + x0, sy = n[0], sz = n[0] * n[1];
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const v = l(l(l(d[i]!, d[i + 1]!, tx), l(d[i + sy]!, d[i + sy + 1]!, tx), ty), l(l(d[i + sz]!, d[i + sz + 1]!, tx), l(d[i + sz + sy]!, d[i + sz + sy + 1]!, tx), ty), tz);
  return v + out;
}

