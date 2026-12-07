import { lettering } from "./font3d.ts";
import type { Node, Primitive, Vec2, Vec3 } from "./scene.ts";
import { add, clamp, dot, len, mul, sub, type V } from "./vec.ts";
import { gridDistance } from "./voxel.ts";

export type Box = { lo: V; hi: V };
export type Surface = "solid" | "glass" | "gloss" | "ground";
export type Leaf = { id: number; tone: number | null; glow: number; surface: Surface; fade: number; emit: number; soft: number };
export type Solid = { d: (p: V) => number; leaf: (p: V) => Leaf; box: Box };

type Ctx = { tone: number | null; glow: number; surface: "solid" | "glass" | "gloss"; id: number | null; next: { id: number } };

const GROUND = { thickness: 0.01, fade: 0.45 };

const h2 = (a: number, b: number) => Math.sqrt(a * a + b * b);
const h3 = (a: number, b: number, c: number) => Math.sqrt(a * a + b * b + c * c);
const toV = (v: Vec3): V => [v[0], v[1], v[2]];
const boxOf = (lo: V, hi: V): Box => ({ lo, hi });
const sym = (x: number, y: number, z: number): Box => boxOf([-x, -y, -z], [x, y, z]);
export const corners = (b: Box): V[] => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.hi[0] : b.lo[0], i & 2 ? b.hi[1] : b.lo[1], i & 4 ? b.hi[2] : b.lo[2]]);

export function boxAround(points: V[]): Box {
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (const p of points)
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a]!, p[a]!);
      hi[a] = Math.max(hi[a]!, p[a]!);
    }
  return { lo, hi };
}

const joinBoxes = (bs: Box[]) => boxAround(bs.flatMap((b) => [b.lo, b.hi]));
const grow = (b: Box, by: number): Box => boxOf(sub(b.lo, [by, by, by]), add(b.hi, [by, by, by]));

function boxDist(b: Box, p: V) {
  const qx = Math.max(b.lo[0] - p[0], p[0] - b.hi[0]), qy = Math.max(b.lo[1] - p[1], p[1] - b.hi[1]), qz = Math.max(b.lo[2] - p[2], p[2] - b.hi[2]);
  return h3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
}

function rotation(deg: Vec3): number[] {
  const [a, b, c] = deg.map((d) => (d * Math.PI) / 180);
  const ca = Math.cos(a!), sa = Math.sin(a!), cb = Math.cos(b!), sb = Math.sin(b!), cc = Math.cos(c!), sc = Math.sin(c!);
  return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca];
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
    const qx = h2(p[0], p[2]), qy = p[1];
    const cax = qx - Math.min(qx, qy < 0 ? r1 : r2), cay = Math.abs(qy) - halfH;
    const t = clamp(((k1x - qx) * k2x + (k1y - qy) * k2y) / k2);
    const cbx = qx - k1x + k2x * t, cby = qy - k1y + k2y * t;
    const s = cbx < 0 && cay < 0 ? -1 : 1;
    return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
  };
}

function polygon(v: readonly Vec2[]) {
  return (px: number, py: number) => {
    let d = (px - v[0]![0]) ** 2 + (py - v[0]![1]) ** 2, s = 1;
    for (let i = 0, j = v.length - 1; i < v.length; j = i, i++) {
      const vi = v[i]!, vj = v[j]!, ex = vj[0] - vi[0], ey = vj[1] - vi[1], wx = px - vi[0], wy = py - vi[1];
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
      d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
      const a = py >= vi[1], b = py < vj[1], c = ex * wy > ey * wx;
      if ((a && b && c) || (!a && !b && !c)) s = -s;
    }
    return s * Math.sqrt(d);
  };
}

function extruded(d2: number, z: number, halfDepth: number, bevel = 0) {
  const a = d2 + bevel, b = Math.abs(z) - halfDepth + bevel;
  return Math.min(Math.max(a, b), 0) + h2(Math.max(a, 0), Math.max(b, 0)) - bevel;
}

function pyramidUnit(h: number) {
  const m2 = h * h + 0.25;
  return (p: V) => {
    let px = Math.abs(p[0]), pz = Math.abs(p[2]);
    const py = p[1];
    if (py < 0) return h3(Math.max(px - 0.5, 0), Math.max(pz - 0.5, 0), py);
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

function primitive(n: Primitive): { d: (p: V) => number; box: Box } {
  switch (n.kind) {
    case "sphere":
      return { d: (p) => len(p) - n.r, box: sym(n.r, n.r, n.r) };
    case "ellipsoid": {
      const [rx, ry, rz] = n.radii, rmin = Math.min(rx, ry, rz);
      return {
        d: (p) => {
          const k0 = h3(p[0] / rx, p[1] / ry, p[2] / rz), k1 = h3(p[0] / (rx * rx), p[1] / (ry * ry), p[2] / (rz * rz));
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
          return h3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
        },
        box: sym(n.size[0] / 2, n.size[1] / 2, n.size[2] / 2),
      };
    }
    case "cylinder": {
      const r = n.round, rad = n.r - r, half = n.h / 2 - r;
      return {
        d: (p) => {
          const dx = h2(p[0], p[2]) - rad, dy = Math.abs(p[1]) - half;
          return Math.min(Math.max(dx, dy), 0) + h2(Math.max(dx, 0), Math.max(dy, 0)) - r;
        },
        box: sym(n.r, n.h / 2, n.r),
      };
    }
    case "cone": {
      const R = Math.max(n.r, n.top);
      return { d: cappedCone(n.h / 2, n.r, n.top), box: sym(R, n.h / 2, R) };
    }
    case "capsule": {
      const a = toV(n.from), b = toV(n.to), ra: V = [n.r, n.r, n.r], rb: V = [n.r2, n.r2, n.r2];
      return { d: n.r === n.r2 ? segment(a, b, n.r) : roundCone(a, b, n.r, n.r2), box: joinBoxes([boxOf(sub(a, ra), add(a, ra)), boxOf(sub(b, rb), add(b, rb))]) };
    }
    case "torus":
      return { d: (p) => h2(h2(p[0], p[2]) - n.R, p[1]) - n.r, box: sym(n.R + n.r, n.r, n.R + n.r) };
    case "wedge": {
      const [w, h, d] = n.size;
      const tri = polygon([[-w / 2, -h / 2], [w / 2, -h / 2], [0, h / 2]]);
      return { d: (p) => extruded(tri(p[0], p[1]), p[2], d / 2), box: sym(w / 2, h / 2, d / 2) };
    }
    case "pyramid": {
      const unit = pyramidUnit(n.h / n.base), s = n.base;
      return { d: (p) => unit([p[0] / s, (p[1] + n.h / 2) / s, p[2] / s]) * s, box: sym(s / 2, n.h / 2, s / 2) };
    }
    case "extrude": {
      const shape = polygon(n.points), xs = n.points.map((p) => p[0]), ys = n.points.map((p) => p[1]);
      return { d: (p) => extruded(shape(p[0], p[1]), p[2], n.depth / 2), box: boxOf([Math.min(...xs), Math.min(...ys), -n.depth / 2], [Math.max(...xs), Math.max(...ys), n.depth / 2]) };
    }
    case "hull": {
      const planes = n.planes;
      return {
        d: (p) => {
          let d = -Infinity;
          for (const q of planes) d = Math.max(d, q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3]);
          return d;
        },
        box: boxAround(n.points.map(toV)),
      };
    }
    case "ogive": {
      const rho = (n.r * n.r + n.h * n.h) / (2 * n.r), cx = n.r - rho, half = n.h / 2;
      return { d: (p) => Math.max(h2(h2(p[0], p[2]) - cx, p[1] + half) - rho, -(p[1] + half)), box: sym(n.r, half, n.r) };
    }
    case "text": {
      const word = lettering(n.text, n.weight), s = n.size, bevel = Math.min(0.04 * s, n.depth / 4);
      return { d: (p) => extruded(word.distance(p[0] / s, p[1] / s) * s, p[2], n.depth / 2, bevel), box: sym((word.width / 2 + 0.05) * s, 0.9 * s, n.depth / 2) };
    }
    case "mesh": {
      const g = n.grid, far = (a: 0 | 1 | 2) => g.lo[a] + (g.n[a] - 1) * g.h;
      return { d: (p) => gridDistance(g, p[0], p[1], p[2]), box: boxOf([g.lo[0], g.lo[1], g.lo[2]], [far(0), far(1), far(2)]) };
    }
  }
}

function nearest(kids: Solid[], p: V): Solid {
  let best = kids[0]!, bd = Infinity;
  for (const k of kids) {
    const v = k.d(p);
    if (v < bd) {
      bd = v;
      best = k;
    }
  }
  return best;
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
          for (let i = 1; i < kids.length; i++) {
            const kid = kids[i]!;
            if (boxDist(kid.box, p) >= d + n.k) continue;
            d = smin(d, kid.d(p), n.k);
          }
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
          let cut: Solid | null = null, worst = base.d(p);
          for (const c of cutters) {
            const v = -c.d(p);
            if (v > worst) {
              worst = v;
              cut = c;
            }
          }
          const bl = base.leaf(p);
          if (!cut) return bl;
          const cl = cut.leaf(p);
          return { ...bl, id: cl.id, tone: cl.tone ?? bl.tone, glow: Math.max(cl.glow, bl.glow) };
        },
        box: base.box,
      };
    }
    case "blend": {
      const a = compile(n.a, ctx), b = compile(n.b, ctx), t = n.t;
      return { d: (p) => a.d(p) * (1 - t) + b.d(p) * t, leaf: (p) => (t < 0.5 ? a : b).leaf(p), box: joinBoxes([a.box, b.box]) };
    }
    case "intersect": {
      const kids = n.kids.map((k) => compile(k, ctx));
      const lo = (a: number) => Math.max(...kids.map((k) => k.box.lo[a]!)), hi = (a: number) => Math.min(...kids.map((k) => k.box.hi[a]!));
      return { d: (p) => kids.reduce((acc, k) => Math.max(acc, k.d(p)), -Infinity), leaf: (p) => kids.reduce((a, b) => (b.d(p) > a.d(p) ? b : a)).leaf(p), box: boxOf([lo(0), lo(1), lo(2)], [hi(0), hi(1), hi(2)]) };
    }
    case "move":
    case "rotate": {
      let a: number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1], c: V = [0, 0, 0], k: Node = n;
      const outer: ((b: Box) => Box)[] = [];
      while (k.kind === "move" || k.kind === "rotate") {
        if (k.kind === "move") {
          const by = toV(k.by);
          c = sub(c, by);
          outer.push((b) => boxOf(add(b.lo, by), add(b.hi, by)));
        } else {
          const m = rotation(k.deg), mt = [m[0]!, m[3]!, m[6]!, m[1]!, m[4]!, m[7]!, m[2]!, m[5]!, m[8]!];
          a = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => mt[i * 3]! * a[j]! + mt[i * 3 + 1]! * a[3 + j]! + mt[i * 3 + 2]! * a[6 + j]!));
          c = applyT(m, c);
          outer.push((b) => boxAround(corners(b).map((q) => apply(m, q))));
        }
        k = k.kid;
      }
      const kid = compile(k, ctx), A = a, C = c;
      const inner = (p: V): V => [A[0]! * p[0] + A[1]! * p[1] + A[2]! * p[2] + C[0], A[3]! * p[0] + A[4]! * p[1] + A[5]! * p[2] + C[1], A[6]! * p[0] + A[7]! * p[1] + A[8]! * p[2] + C[2]];
      return { d: (p) => kid.d(inner(p)), leaf: (p) => kid.leaf(inner(p)), box: outer.reduceRight((b, f) => f(b), kid.box) };
    }
    case "scale": {
      const s = n.s, kid = compile(n.kid, ctx);
      return { d: (p) => kid.d(mul(p, 1 / s)) * s, leaf: (p) => kid.leaf(mul(p, 1 / s)), box: boxOf(mul(kid.box.lo, s), mul(kid.box.hi, s)) };
    }
    case "tone":
      return compile(n.kid, { ...ctx, tone: n.t });
    case "glow":
      return compile(n.kid, { ...ctx, glow: Math.max(ctx.glow, n.t) });
    case "emit": {
      const kid = compile(n.kid, ctx), soft = Math.min(...[0, 1, 2].map((a) => (kid.box.hi[a]! - kid.box.lo[a]!) / 2)), t = n.t;
      return { d: kid.d, leaf: (p) => ({ ...kid.leaf(p), emit: t, soft }), box: kid.box };
    }
    case "glass":
      return compile(n.kid, { ...ctx, surface: "glass" });
    case "gloss":
      return compile(n.kid, { ...ctx, surface: ctx.surface === "glass" ? "glass" : "gloss" });
    case "ground": {
      const r = n.r, half = r * GROUND.thickness, id = ++ctx.next.id;
      return {
        d: (p) => {
          const q = h2(p[0], p[2]) - r, y = Math.abs(p[1] + half) - half;
          return Math.min(Math.max(q, y), 0) + h2(Math.max(q, 0), Math.max(y, 0));
        },
        leaf: (p) => ({ id, tone: null, glow: 0, surface: "ground", fade: clamp((1 - h2(p[0], p[2]) / r) / GROUND.fade), emit: 0, soft: 1 }),
        box: boxOf([-r, -2 * half, -r], [r, 0, r]),
      };
    }
    case "mirror": {
      const kid = compile(n.kid, ctx), flip = (p: V): V => [-p[0], p[1], p[2]];
      return {
        d: (p) => Math.min(kid.d(p), kid.d(flip(p))),
        leaf: (p) => (kid.d(p) <= kid.d(flip(p)) ? kid.leaf(p) : kid.leaf(flip(p))),
        box: joinBoxes([kid.box, boxOf([-kid.box.hi[0], kid.box.lo[1], kid.box.lo[2]], [-kid.box.lo[0], kid.box.hi[1], kid.box.hi[2]])]),
      };
    }
    default: {
      const { d, box } = primitive(n);
      const leaf: Leaf = { id: ctx.id ?? ++ctx.next.id, tone: ctx.tone, glow: ctx.glow, surface: ctx.surface, fade: 1, emit: 0, soft: 1 };
      return { d, leaf: () => leaf, box };
    }
  }
}

export const solidOf = (nodes: Node[]): Solid => compile({ kind: "union", kids: nodes }, { tone: null, glow: 0, surface: "solid", id: null, next: { id: 0 } });

export const withoutGround = (n: Node): Node | null => strip(n, (k) => k.kind === "ground");
export const withoutGlass = (n: Node): Node | null => strip(n, (k) => k.kind === "glass");
export const withoutEmit = (n: Node): Node | null => strip(n, (k) => k.kind === "emit");

export function emitOnly(n: Node): Node | null {
  switch (n.kind) {
    case "emit":
      return n;
    case "union":
    case "smooth":
    case "intersect": {
      const kids = n.kids.map(emitOnly).filter((k): k is Node => k !== null);
      if (kids.length === 0) return null;
      if (n.kind === "intersect") return kids.length === n.kids.length ? { ...n, kids } : null;
      return n.kind === "smooth" && kids.length < 2 ? (kids[0] ?? null) : { ...n, kids };
    }
    case "blend": {
      const a = emitOnly(n.a), b = emitOnly(n.b);
      return a && b ? { ...n, a, b } : (a ?? b);
    }
    case "subtract": {
      const base = emitOnly(n.base);
      return base && { ...n, base };
    }
    case "move":
    case "rotate":
    case "scale":
    case "tone":
    case "glow":
    case "glass":
    case "gloss":
    case "mirror": {
      const kid = emitOnly(n.kid);
      return kid && { ...n, kid };
    }
    default:
      return null;
  }
}

function strip(n: Node, drop: (n: Node) => boolean): Node | null {
  if (drop(n)) return null;
  const again = (k: Node) => strip(k, drop);
  switch (n.kind) {
    case "union":
    case "smooth":
    case "intersect": {
      const kids = n.kids.map(again);
      if (kids.every((k, i) => k === n.kids[i])) return n;
      const left = kids.filter((k): k is Node => k !== null);
      return left.length === 0 || (n.kind === "intersect" && left.length < n.kids.length) ? null : { ...n, kids: left };
    }
    case "blend": {
      const a = again(n.a), b = again(n.b);
      if (a === n.a && b === n.b) return n;
      return a && b ? { ...n, a, b } : (a ?? b);
    }
    case "subtract": {
      const base = again(n.base);
      return base === n.base ? n : base && { ...n, base };
    }
    case "move":
    case "rotate":
    case "scale":
    case "tone":
    case "glow":
    case "emit":
    case "glass":
    case "gloss":
    case "mirror": {
      const kid = again(n.kid);
      return kid === n.kid ? n : kid && { ...n, kid };
    }
    default:
      return n;
  }
}
