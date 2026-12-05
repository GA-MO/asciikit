import { capsule, cone, cylinder, ellipsoid, extrude, smoothUnion, torus, union, type Scene, type Vec2 } from "../lib/scene.ts";

export const prompt = "A retro-futurist rocket in side view climbing diagonally toward the upper right, porthole facing camera. Key light from the upper left rolling across the round hull; dark swept fins and nozzle for contrast; a white-hot plume trailing behind. Mood: optimistic lift-off.";

const hull = smoothUnion(cylinder(0.72, 1.9), ellipsoid([0.72, 1.55, 0.72]).at(0, 0.95, 0), ellipsoid([0.72, 0.4, 0.72]).at(0, -0.95, 0), 0.15);
const band = cylinder(0.75, 0.2).at(0, 0.85, 0).tone(0.12);
const rim = torus(0.4, 0.12).rotate(90, 0, 0).at(0, 0.15, 0.7);
const glass = cylinder(0.34, 0.12).rotate(90, 0, 0).at(0, 0.15, 0.68).tone(0);
const sweep: Vec2[] = [[0, 0.35], [1.0, -0.55], [1.1, -1.6], [0, -1.0]];
const fin = extrude(sweep, 0.16).at(0.55, -0.35, 0).tone(0.18);
const nozzle = cone(0.5, 0.4, 0.34).at(0, -1.35, 0).tone(0.25);
const plume = union(
  capsule([0, -1.55, 0], [0, -2.6, 0], 0.4, 0.1).glow(1),
  capsule([0.2, -1.65, 0], [0.5, -2.35, 0], 0.15, 0.05).glow(0.7),
  capsule([-0.2, -1.65, 0], [-0.48, -2.25, 0], 0.14, 0.05).glow(0.7),
);

export const scene: Scene = {
  parts: [union(hull, band, rim, glass, fin.mirrorX(), nozzle, plume).rotate(6, 0, -38)],
  tone: { ambient: 0.22 },
};
