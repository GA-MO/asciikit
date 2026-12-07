import { hull, union, type Scene, type Shape, type Vec3 } from "../lib/scene.ts";

export const prompt = "A red deer stag carved as a faceted sculpture in unglazed white porcelain, three-quarter view, standing alert with one foreleg raised: every plane cut flat with a sharp ridge where two meet, a deep chest, slender jointed legs, the neck lifted and a crown of polished steel antlers that grow branch by branch. Key light from the upper left so each facet holds its own tone, a rim light behind tracing the silhouette; museum plinth, quiet and regal.";

const ring = (c: Vec3, ry: number, rz: number, sides: number, turn: number): Vec3[] =>
  Array.from({ length: sides }, (_, i): Vec3 => {
    const a = turn + (2 * Math.PI * i) / sides, j = 1 + 0.09 * Math.sin(i * 12.9898 + c[0] * 7 + c[1] * 3);
    return [c[0] + 0.045 * ry * Math.sin(i * 2.3 + c[1]), c[1] + ry * j * Math.cos(a), c[2] + rz * j * Math.sin(a)];
  });
const loft = (...rings: Vec3[][]): Shape => hull(rings.flat());

function limb(a: Vec3, b: Vec3, ra: number, rb: number, sides = 5): Shape {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0] ?? 0, d[1] ?? 0, d[2] ?? 0);
  const [dx, dy, dz] = [(d[0] ?? 0) / l, (d[1] ?? 0) / l, (d[2] ?? 0) / l];
  const up: Vec3 = Math.abs(dy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const ux0 = dy * up[2] - dz * up[1], uy0 = dz * up[0] - dx * up[2], uz0 = dx * up[1] - dy * up[0], ul = Math.hypot(ux0, uy0, uz0);
  const u: Vec3 = [ux0 / ul, uy0 / ul, uz0 / ul], v: Vec3 = [dy * u[2] - dz * u[1], dz * u[0] - dx * u[2], dx * u[1] - dy * u[0]];
  const at = (o: Vec3, r: number) => Array.from({ length: sides }, (_, i): Vec3 => {
    const t = 0.4 + (2 * Math.PI * i) / sides, cu = Math.cos(t) * r, sv = Math.sin(t) * r;
    return [o[0] + u[0] * cu + v[0] * sv, o[1] + u[1] * cu + v[1] * sv, o[2] + u[2] * cu + v[2] * sv];
  });
  return hull([...at(a, ra), ...at(b, rb)]);
}

const leg = (hip: Vec3, knee: Vec3, hoof: Vec3): Shape => union(limb(hip, knee, 0.11, 0.06), limb(knee, hoof, 0.05, 0.04, 4), limb(hoof, [hoof[0] - 0.07, hoof[1] - 0.04, hoof[2]], 0.045, 0.035, 4));

const body = union(
  loft(ring([-0.66, 1.3, 0], 0.27, 0.2, 5, 0.3), ring([-0.36, 1.22, 0], 0.38, 0.28, 6, 0.9), ring([0.06, 1.2, 0], 0.31, 0.26, 5, 0.1)),
  loft(ring([0.06, 1.2, 0], 0.31, 0.26, 5, 0.1), ring([0.5, 1.3, 0], 0.34, 0.27, 6, 0.7), ring([0.8, 1.38, 0], 0.18, 0.15, 4, 0.2)),
  loft(ring([-0.54, 1.42, 0], 0.21, 0.17, 5, 0.5), ring([-0.78, 1.98, 0], 0.13, 0.1, 4, 0.1)),
  loft(ring([-0.8, 2.04, 0], 0.14, 0.11, 5, 0.6), ring([-1.02, 1.95, 0], 0.09, 0.075, 4, 0.2), ring([-1.2, 1.83, 0], 0.055, 0.05, 4, 0.8)),
  limb([-0.8, 2.12, 0.07], [-0.68, 2.24, 0.3], 0.08, 0.045, 3),
  limb([-0.8, 2.12, -0.07], [-0.68, 2.24, -0.3], 0.08, 0.045, 3),
  limb([0.84, 1.45, 0], [0.96, 1.28, 0], 0.07, 0.035, 4),
  leg([-0.45, 1.02, 0.12], [-0.66, 0.6, 0.13], [-0.53, 0.28, 0.13]),
  leg([-0.43, 1.02, -0.12], [-0.44, 0.52, -0.13], [-0.46, 0.04, -0.13]),
  leg([0.55, 1.06, 0.13], [0.72, 0.56, 0.14], [0.62, 0.04, 0.14]),
  leg([0.55, 1.06, -0.13], [0.72, 0.56, -0.14], [0.6, 0.04, -0.14]),
);

const antler = (s: number, grow: number): Shape => {
  const at = (p: Vec3): Vec3 => [-0.76 + (p[0] + 0.76) * grow, 2.12 + (p[1] - 2.12) * grow, s * (0.06 + (p[2] - 0.06) * grow)];
  const beam: Vec3[] = [[-0.76, 2.12, 0.06], [-0.6, 2.5, 0.26], [-0.62, 2.92, 0.34], [-0.84, 3.2, 0.3]];
  return union(
    ...beam.slice(1).map((p, i) => limb(at(beam[i] ?? p), at(p), 0.06 - i * 0.008, 0.052 - i * 0.008, 4)),
    limb(at([-0.69, 2.3, 0.19]), at([-1.0, 2.43, 0.25]), 0.05, 0.038, 4),
    limb(at([-0.61, 2.68, 0.3]), at([-0.88, 2.86, 0.4]), 0.048, 0.038, 4),
    limb(at([-0.62, 2.92, 0.34]), at([-0.47, 3.22, 0.4]), 0.046, 0.038, 4),
  );
};

export const scene = (t: number): Scene => {
  const grow = 0.2 + 0.8 * (0.5 + 0.5 * Math.cos(2 * Math.PI * t));
  return {
    parts: [union(body, union(antler(1, grow), antler(-1, grow)).tone(0.9).gloss()).rotate(0, -30, 0).rotate(4, 0, 0)],
    light: "upper-left",
    edges: true,
    tone: { ambient: 0.14, exposure: 0.2, rim: 0.8 },
    cols: 140,
    aspect: 0.85,
  };
};
