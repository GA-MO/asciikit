import { capsule, cylinder, extrude, intersect, sphere, torus, union, type Scene, type Shape, type Vec2 } from "../lib/scene.ts";

export const prompt = "An ornate dagger lying diagonally across a wide frame, point toward the upper left, seen from slightly above like a product hero shot: a long polished double-edged blade swelling to a central ridge and tapering to a needle point, a crossguard with rounded ball ends, a grip wrapped in dark bands and a round pommel. A point light from the upper left runs a crisp highlight down the ridge to the tip while the hilt falls back into shadow. Mood: premium, dramatic, quiet.";

const W = 0.21, T = 0.1, L = 3.4, R = (W * W + T * T) / (2 * T);
const along = (r: number, h: number, x: number): Shape => cylinder(r, h).rotate(0, 0, 90).at(x, 0, 0);
const lens = (z: number): Shape => cylinder(R, L + 1).rotate(0, 0, 90).at(L / 2, 0, z);
const outline: Vec2[] = [[0, -W], [L * 0.6, -W * 0.9], [L * 0.86, -W * 0.6], [L, 0], [L * 0.86, W * 0.6], [L * 0.6, W * 0.9], [0, W]];
const blade = intersect(lens(R - T), lens(T - R), extrude(outline, 1)).gloss();
const guard = union(capsule([0, -0.62, 0], [0, 0.62, 0], 0.1), sphere(0.16).at(0, 0.66, 0), sphere(0.16).at(0, -0.66, 0), along(0.17, 0.14, -0.08)).gloss();
const core = along(0.14, 1.0, -0.65);
const wraps = union(...[0, 1, 2, 3].map((i) => torus(0.14, 0.06).rotate(0, 0, 90).at(-0.33 - i * 0.22, 0, 0))).tone(0.04);
const pommel = union(along(0.15, 0.1, -1.18), sphere(0.24).at(-1.42, 0, 0)).gloss();

export const scene: Scene = {
  parts: [union(blade, guard, core, wraps, pommel).rotate(0, 0, 160).rotate(14, 0, 0)],
  light: "upper-left",
  tone: { ambient: 0.2, gamma: 1.3, floor: 0.04 },
  cols: 130,
  aspect: 2.1,
};
