import { hull, quadruped, union, type Scene, type Shape, type Vec3 } from "../lib/scene.ts";

export const prompt = "A red deer stag carved in unglazed white porcelain, three-quarter view, standing alert: a deep chest, slender jointed legs, the neck lifted and a crown of polished steel antlers that grow tine by tine. Key light from the upper left, a rim light behind tracing the silhouette; museum plinth, quiet and regal.";

function tine(a: Vec3, b: Vec3, ra: number, rb: number): Shape {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d: Vec3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
  const u0: Vec3 = [d[1], -d[0], 0], ul = Math.hypot(...u0) || 1, u: Vec3 = [u0[0] / ul, u0[1] / ul, 0];
  const v: Vec3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const ring = (o: Vec3, r: number) => [0, 1, 2, 3].map((i): Vec3 => {
    const c = r * Math.cos(0.4 + (i * Math.PI) / 2), s = r * Math.sin(0.4 + (i * Math.PI) / 2);
    return [o[0] + u[0] * c + v[0] * s, o[1] + u[1] * c + v[1] * s, o[2] + u[2] * c + v[2] * s];
  });
  return hull([...ring(a, ra), ...ring(b, rb)]);
}

function antler(side: number, grow: number): Shape {
  const at = (p: Vec3): Vec3 => [p[0] * grow, p[1] * grow, side * (0.03 + p[2] * grow)];
  const beam: Vec3[] = [[0, 0, 0], [0.08, 0.2, 0.12], [0.07, 0.42, 0.17], [-0.06, 0.58, 0.15]];
  return union(
    ...beam.slice(1).map((p, i) => tine(at(beam[i] ?? p), at(p), 0.046 - i * 0.004, 0.042 - i * 0.004)),
    tine(at([0.05, 0.1, 0.07]), at([-0.13, 0.17, 0.1]), 0.038, 0.034),
    tine(at([0.08, 0.3, 0.15]), at([-0.07, 0.4, 0.2]), 0.037, 0.034),
    tine(at([0.07, 0.42, 0.17]), at([0.17, 0.6, 0.2]), 0.037, 0.034),
  );
}

export const scene = (t: number): Scene => {
  const grow = 0.25 + 0.75 * (0.5 + 0.5 * Math.cos(2 * Math.PI * t));
  const r = quadruped("deer", { antlers: 0, joints: { neck: 8, head: -6, "frontLeft.shoulder": 30, "frontLeft.elbow": 70, "frontLeft.wrist": 95, "frontLeft.fetlock": 40 } });
  const crown = r.on("head", union(antler(1, grow), antler(-1, grow)).at(0.02, 0.07, 0));
  return {
    parts: [union(r.body, crown.tone(0.9).gloss()).rotate(0, -30, 0).rotate(4, 0, 0)],
    light: "upper-left",
    tone: { ambient: 0.14, rim: 0.8, exposure: -0.25 },
    cols: 110,
    aspect: 0.95,
  };
};
