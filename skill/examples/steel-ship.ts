import { capsule, cone, cylinder, ellipsoid, extrude, smoothUnion, torus, union, type Scene, type Shape, type Vec2 } from "../lib/scene.ts";

export const prompt = "A tall polished stainless-steel rocket ship standing upright on its launch mount in a tall portrait frame, seen from a little below. A long smooth cylindrical hull with a rounded nose, two small forward flaps near the top and two broad aft flaps at the base, panel seams as thin dark rings, a cluster of engine bells under the base with a short white-hot plume. A hard point light rakes the hull from the left so the steel turns from a mirror-bright edge into deep shadow, the plume the second light. Mood: quiet power before ignition.";

const ring = (y: number): Shape => cylinder(0.535, 0.07).at(0, y, 0);
const hull = smoothUnion(cylinder(0.52, 4.8).at(0, 2.4, 0), ellipsoid([0.52, 1.35, 0.52]).at(0, 4.8, 0), 0.25).gloss();
const seams = union(ring(0.95), ring(1.75), ring(2.55), ring(3.35), ring(4.15), ring(4.85)).tone(0.05);
const foreShape: Vec2[] = [[0, 0.1], [0.3, -0.12], [0.4, -0.75], [0, -0.85]];
const fore = extrude(foreShape, 0.05).at(0.44, 5.0, 0).rotate(0, -15, 0).tone(0.6).gloss();
const aftShape: Vec2[] = [[0, 0], [0.5, -0.5], [0.75, -1.45], [0.68, -1.6], [0, -1.5]];
const aft = extrude(aftShape, 0.07).at(0.46, 1.65, 0).rotate(0, -15, 0).tone(0.6).gloss();
const bell = (x: number, z: number): Shape => cone(0.19, 0.34, 0.09).at(x, -0.12, z).tone(0.3).gloss();
const bells = union(bell(-0.23, 0.1), bell(0.23, 0.1), bell(0, -0.2));
const plume = union(capsule([0, -0.3, 0.05], [0, -1.15, 0.05], 0.42, 0.14).glow(0.9), capsule([0, -0.3, 0.05], [0, -1.5, 0.05], 0.22, 0.03).glow(1));
const mount = union(torus(0.7, 0.09).at(0, -0.02, 0), capsule([0.72, -0.02, 0.1], [1.05, -1.1, 0.25], 0.08).mirrorX()).tone(0.4);

export const scene: Scene = {
  parts: [union(hull, seams, union(fore, aft).mirrorX(), bells, plume, mount).at(0, -2.3, 0).rotate(-4, -10, 0)],
  light: "side",
  tone: { exposure: 0.5, ambient: 0.1, floor: 0.05 },
  cols: 110,
  aspect: 0.5,
};
