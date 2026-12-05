import { capsule, cylinder, ellipsoid, smoothUnion, sphere, union, wedge, type Scene, type Shape } from "../../../skill/lib/scene.ts";

export const prompt = "An owl perched on a short branch in a tall portrait frame, facing the viewer with its head turned slightly, a big pale facial disc rimmed in dark and two large staring eyes with black pupils and a bright glint, a small pale hooked beak, ear tufts, folded wings and talons gripping the bark. Point light from the upper left lighting the face and breast, the far side of the body falling into deep shadow on the dark field; a quiet, watchful night portrait.";

const plate = (r: number, depth: number, x: number, z: number): Shape => cylinder(r, depth, depth * 0.4).rotate(90, 0, 0).at(x, 0, z);
const pair = (r: number, depth: number, x: number, z: number): Shape => smoothUnion(plate(r, depth, -x, z), plate(r, depth, x, z), 0.1);
const disc = union(pair(0.48, 0.12, 0.37, 0.72).tone(1), pair(0.55, 0.1, 0.39, 0.66).tone(0.08));
const eyes = union(plate(0.26, 0.1, -0.37, 0.8), plate(0.26, 0.1, 0.37, 0.8)).tone(0);
const glints = union(sphere(0.11).at(-0.42, -0.04, 0.84), sphere(0.11).at(0.32, -0.04, 0.84)).tone(1);

const tuft = wedge([0.34, 0.5, 0.16]).rotate(0, 0, 24).at(-0.58, 0.78, 0.05).tone(0.55);

const head = union(
  ellipsoid([0.95, 0.82, 0.72]).tone(0.45),
  disc,
  eyes,
  glints,
  capsule([0, -0.12, 0.84], [0, -0.44, 0.94], 0.11, 0.045).tone(0.9),
  tuft,
  tuft.mirrorX(),
)
  .rotate(-14, -14, 0)
  .at(0, 2.5, 0);

const body = smoothUnion(ellipsoid([0.82, 1.05, 0.66]).at(0, 1.15, 0), ellipsoid([0.62, 0.4, 0.5]).at(0, 1.85, 0), 0.25).tone(0.95);
const breast = union(
  ...[0, 1, 2, 3].flatMap((r) => [-1, 0, 1].map((c) => capsule([c * 0.24 - 0.06, 1.45 - r * 0.25, 0.66 - Math.abs(c) * 0.1], [c * 0.24 + 0.06, 1.4 - r * 0.25, 0.66 - Math.abs(c) * 0.1], 0.05))),
).tone(0.1);
const wing = union(
  ellipsoid([0.32, 0.95, 0.55]).rotate(0, 0, -8).at(0.72, 1.1, 0.05).tone(0.5),
  ...[0, 1, 2].map((i) => capsule([0.6 + 0.12 * i, 1.05 - 0.1 * i, 0.56 - 0.1 * i], [0.6 + 0.1 * i, 0.4 - 0.05 * i, 0.45 - 0.1 * i], 0.06).tone(0.2)),
);
const wings = union(wing, wing.mirrorX());
const tail = wedge([0.5, 0.6, 0.18]).rotate(0, 0, 180).at(0, -0.3, -0.1).tone(0.5);
const talons = union(...[-0.32, -0.18, 0.18, 0.32].map((x) => capsule([x, 0.25, 0.35], [x * 1.1, -0.02, 0.5], 0.08, 0.05))).tone(0.85);
const branch = union(capsule([-1.45, -0.08, 0], [1.45, 0.08, 0], 0.22), capsule([0.95, 0.04, 0], [1.35, -0.4, 0.1], 0.09)).tone(0.45);

export const scene: Scene = {
  parts: [union(body, breast, wings, head, tail, talons, branch).rotate(4, -8, 0)],
  light: "upper-left",
  tone: { ambient: 0.12, floor: 0.04, exposure: 0.15, contrast: 1.6 },
  cols: 120,
  aspect: 0.82,
};
