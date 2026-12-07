import { capsule, cone, cylinder, extrude, ogive, union, type Scene, type Shape, type Vec2 } from "../../../skill/lib/scene.ts";

export const prompt = "A launch vehicle at max-q climbing hard to the upper right across a wide frame: a slim white body with dark interstage bands, an ogive nose, four swept fins and a white-hot plume with shock diamonds trailing behind, a thin contrail arcing back down out of frame. Key light low from the left, the plume the second light. Mood: the hero of a launch-day poster.";

const BR = 0.18, NOZ = -0.31;
const band = (y0: number, y1: number, r: number, t: number) => cylinder(r, y1 - y0).at(0, (y0 + y1) / 2, 0).tone(t);
const quad: Vec2[] = [[BR * 0.9, 0.04], [BR * 2.05, -0.05], [BR * 2.05, 0.12], [BR * 0.9, 0.66]];
const fin = extrude(quad, 0.028).tone(0.92);
const top: Shape = union(
  band(2.36, 2.78, BR, 1),
  cone(BR, 0.12, BR * 1.12).at(0, 2.84, 0).tone(0.45),
  band(2.9, 3.3, BR * 1.12, 1),
  ogive(BR * 1.12, 0.84).at(0, 3.3 + 0.42, 0),
);
const body: Shape = union(
  band(0.7, 2.08, BR, 1),
  band(0.12, 0.7, BR, 0.3),
  band(2.08, 2.36, BR * 1.002, 0.3),
  band(1.48, 1.52, BR * 1.004, 0.55),
  cone(BR, 0.19, BR * 0.7).rotate(180, 0, 0).at(0, 0.025, 0).tone(0.3),
  cone(BR * 0.46, 0.09, BR * 0.33).rotate(180, 0, 0).at(0, -0.105, 0).tone(0.72),
  cone(BR * 0.8, -0.15 - NOZ, BR * 0.33).at(0, (NOZ - 0.15) / 2, 0).tone(0.72),
  ...[0, 90, 180, 270].map((a) => fin.rotate(0, a, 0)),
);
const plume = union(
  ...[0, 1, 2, 3, 4, 5].map((k) => cone(BR * (0.72 + 0.09 * (k + 1)), 0.225, BR * (0.72 + 0.09 * k)).at(0, NOZ - 0.1125 - 0.225 * k, 0).emit(0.62 - k * 0.09)),
  ...[0, 1, 2, 3].map((k) => cone(BR * 0.42, 0.2, BR * 0.2).rotate(180, 0, 0).at(0, NOZ - 0.13 - 0.36 * k, 0).emit(1 - k * 0.2)),
);
const pose = (s: Shape) => s.rotate(0, -35.5, 0).rotate(16, 0, 0).rotate(0, 0, 0.95 * 57.2958 - 90);
const trail = union(...[0, 1, 2, 3, 4, 5, 6].map((k) => capsule([0.05 * k * k, NOZ - 1.4 - 0.5 * k, 0], [0.05 * (k + 1) * (k + 1), NOZ - 1.9 - 0.5 * k, 0], 0.03, 0.03))).emit(0.35);

export const scene: Scene = {
  parts: [pose(union(body, plume))],
  bleed: [pose(top), pose(trail)],
  light: "side",
  tone: { floor: 0.04, rim: 0.7, ambient: 0.08 },
  cols: 110,
  aspect: 1,
};
