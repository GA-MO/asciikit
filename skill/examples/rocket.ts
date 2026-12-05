import { capsule, cone, cylinder, ellipsoid, extrude, smoothUnion, sphere, torus, union, type Scene, type Vec2 } from "../lib/scene.ts";

export const prompt = "A retro-futurist rocket lifting off in a tall portrait frame, almost upright with a slight lean to the right. Pointed nose cone, a ringed porthole facing camera, two hull seams, swept fins standing clear of the hull and a flared nozzle above a full, white-hot flame. Key light low from the left so the hull turns from a bright edge into a shadow side that opens into the night, the flame the second light source. Mood: optimistic lift-off.";

const hull = smoothUnion(cylinder(0.72, 1.9), ellipsoid([0.72, 1.45, 0.72]).at(0, 0.95, 0), ellipsoid([0.72, 0.35, 0.72]).at(0, -0.95, 0), 0.15);
const nose = cone(0.3, 0.55, 0.02).at(0, 2.55, 0).tone(0.25);
const seams = union(cylinder(0.75, 0.09).at(0, -0.62, 0), cylinder(0.75, 0.09).at(0, 0.82, 0)).tone(0.08);
const rim = torus(0.36, 0.09).rotate(90, 0, 0).at(0, 0.2, 0.72).glow(0.45);
const glass = cylinder(0.3, 0.1).rotate(90, 0, 0).at(0, 0.2, 0.7).tone(0);
const glint = sphere(0.08).at(-0.12, 0.32, 0.77).glow(1);
const sweep: Vec2[] = [[0, 0], [0.55, -0.55], [0.6, -1.25], [0, -1.0]];
const fin = extrude(sweep, 0.18).at(0.8, -0.35, 0).tone(0.55);
const strut = capsule([0.6, -0.6, 0], [0.85, -0.6, 0], 0.08).tone(0.2);
const nozzle = union(cone(0.55, 0.42, 0.36).at(0, -1.36, 0), torus(0.53, 0.075).at(0, -1.56, 0)).tone(0.3);
const flame = union(
  capsule([0, -1.62, 0], [0, -2.75, 0], 0.55, 0.22).glow(1),
  capsule([0, -1.7, 0], [0, -3.2, 0], 0.3, 0.06).glow(1),
);

export const scene: Scene = {
  parts: [union(hull, nose, seams, rim, glass, glint, union(fin, strut).mirrorX(), nozzle, flame).rotate(8, 0, -6)],
  light: "side",
  tone: { ambient: 0.06, exposure: -0.45, contrast: 0.8, floor: 0.06 },
  cols: 90,
  aspect: 0.62,
};
