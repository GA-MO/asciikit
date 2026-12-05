import { capsule, cone, ellipsoid, smoothUnion, sphere, union, type Scene } from "../api.ts";
export const prompt = "a 12-part four-legged animal in side view, eyes of radius 1/30 of its height";
const body = ellipsoid([1.3, 0.6, 0.55]);
const head = sphere(0.5).at(1.45, 0.55, 0);
const snout = ellipsoid([0.3, 0.22, 0.25]).at(1.9, 0.42, 0);
const ear = cone(0.18, 0.45).rotate(0, 0, -15).at(1.35, 1.05, 0.22);
const leg = (x: number, z: number) => capsule([x, -0.2, z], [x, -1.3, z], 0.17, 0.14);
const tail = capsule([-1.2, 0.2, 0], [-1.9, 0.9, 0], 0.12, 0.06);
const eye = sphere(0.09).at(1.72, 0.68, 0.28).tone(0);
export const scene: Scene = {
  parts: [union(smoothUnion(body, head, 0.25), snout, ear, ear.at(0, 0, -0.44), leg(0.8, 0.3), leg(0.8, -0.3), leg(-0.8, 0.3), leg(-0.8, -0.3), tail, eye, eye.at(0, 0, -0.56)).rotate(0, -20, 0)],
};
