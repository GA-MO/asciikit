import { capsule, ellipsoid, sphere, union, wedge, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A cat sitting side-on, head to the right, its tail curled round its body.";

const haunch = ellipsoid([0.75, 0.7, 0.6]).at(-0.2, -0.75, 0);
const chest = ellipsoid([0.5, 0.95, 0.5]).rotate(0, 0, -15).at(0.25, -0.2, 0);
const head = sphere(0.5).at(0.45, 0.95, 0);
const backEar = wedge([0.35, 0.45, 0.15]).rotate(0, 0, 15).at(0.25, 1.4, 0);
const frontEar = wedge([0.35, 0.45, 0.15]).rotate(0, 0, -15).at(0.68, 1.38, 0);
const muzzle = ellipsoid([0.22, 0.16, 0.22]).at(0.9, 0.85, 0);
const eye = sphere(0.17).at(0.62, 1.02, 0.42).tone(0);
const frontLeg = capsule([0.4, -0.5, 0.2], [0.45, -1.35, 0.2], 0.13);
const tail = union(
  capsule([-0.85, -1.1, 0], [-0.5, -1.3, 0.45], 0.13),
  capsule([-0.5, -1.3, 0.45], [0.1, -1.35, 0.62], 0.12),
  capsule([0.1, -1.35, 0.62], [0.65, -1.3, 0.45], 0.12, 0.08),
).tone(0.15);

export const scene: Scene = {
  parts: [union(haunch, chest, head, backEar, frontEar, muzzle, eye, frontLeg, tail).rotate(0, -20, 0)],
  cols: 96,
};
