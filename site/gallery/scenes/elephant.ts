import { capsule, ellipsoid, ground, smoothUnion, sphere, union, type Scene, type Shape, type Vec3 } from "../../../skill/lib/scene.ts";

export const prompt = "A great elephant walking in three-quarter side view across a wide frame, head to the left, the trunk curling forward, a large fanned ear, curved pale tusks, thick legs mid-stride and a small tail, standing on a floor that catches its soft shadow. Point light from the upper left carving the domed back, the ear and the heavy legs, the belly and far side falling into deep shadow; mood: slow, massive and calm.";

const spline = (pts: Vec3[], t: number): Vec3 => {
  const n = pts.length - 1;
  const s = Math.min(t * n, n - 1e-6);
  const i = Math.floor(s);
  const u = s - i;
  const p = (k: number): Vec3 => pts[Math.max(0, Math.min(n, k))] ?? [0, 0, 0];
  const a = p(i - 1);
  const b = p(i);
  const c = p(i + 1);
  const d = p(i + 2);
  const f = (j: 0 | 1 | 2): number =>
    0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u);
  return [f(0), f(1), f(2)];
};

const tube = (pts: Vec3[], n: number, r0: number, r1: number): Shape =>
  union(...Array.from({ length: n }, (_, i) => capsule(spline(pts, i / n), spline(pts, (i + 1) / n), r0 + (r1 - r0) * (i / n), r0 + (r1 - r0) * ((i + 1) / n))));

const body = smoothUnion(
  ellipsoid([1.45, 1.0, 0.9]).at(0.2, 2.05, 0),
  ellipsoid([0.8, 0.9, 0.85]).at(-0.85, 2.2, 0),
  0.4,
);

const head = smoothUnion(
  ellipsoid([0.82, 0.85, 0.68]).at(-2.05, 2.4, 0),
  ellipsoid([0.45, 0.55, 0.46]).at(-2.6, 1.85, 0),
  0.3,
);

const trunk = tube([[-2.7, 1.8, 0], [-2.95, 1.2, 0.05], [-3.05, 0.65, 0.1], [-3.35, 0.32, 0.15], [-3.8, 0.38, 0.15], [-4.02, 0.7, 0.12], [-3.9, 0.98, 0.1]], 18, 0.36, 0.13);

const earShape = smoothUnion(
  ellipsoid([0.8, 0.85, 0.2]).at(0, 0.3, 0),
  ellipsoid([0.42, 0.6, 0.18]).at(0.1, -0.6, 0),
  0.3,
);
const ear = union(earShape.tone(0.95), earShape.scale(0.8).at(-0.04, 0.02, 0.09).tone(0.25)).rotate(0, -20, -8).at(-1.3, 2.1, 0.88);

const tusk = (z: number): Shape => tube([[-2.5, 1.72, z], [-2.95, 1.38, z + 0.08], [-3.5, 1.38, z + 0.12], [-3.92, 1.8, z + 0.12]], 10, 0.15, 0.05);
const tusks = union(tusk(0.36), tusk(-0.36)).tone(1).gloss();

const eye = sphere(0.12).at(-2.45, 2.5, 0.55).tone(0);

const leg = (x: number, z: number, swing: number): Shape =>
  union(capsule([x, 1.7, z], [x + swing, 0.35, z], 0.42, 0.36), ellipsoid([0.4, 0.28, 0.4]).at(x + swing, 0.28, z));

const legs = union(
  leg(-0.9, 0.42, -0.4),
  leg(-0.8, -0.42, 0.3),
  leg(0.95, 0.42, 0.35),
  leg(1.05, -0.42, -0.3),
);

const tail = union(tube([[1.6, 2.4, 0], [1.85, 1.9, 0.05], [1.92, 1.4, 0.1]], 4, 0.075, 0.05), ellipsoid([0.08, 0.16, 0.08]).at(1.93, 1.28, 0.1));

const elephant = union(smoothUnion(body, head, legs, 0.25), trunk, ear, eye, tail).tone(0.8);

export const scene: Scene = {
  parts: [union(elephant, tusks, ground(5)).rotate(0, -20, 0).rotate(12, 0, 0)],
  light: "upper-left",
  tone: { ambient: 0.16, exposure: 0.25, gamma: 1.1, floor: 0.04 },
  cols: 140,
  aspect: 1.6,
};
