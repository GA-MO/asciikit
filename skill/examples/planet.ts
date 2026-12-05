import { box, cylinder, intersect, sphere, subtract, union, type Scene } from "../lib/scene.ts";

export const prompt = "A ringed gas giant tilted 25 degrees, the ring sweeping in front of the globe and behind it, cloud bands across the face, a small moon at the upper left. Hard light from the upper right; cinematic, deep-space stillness.";

const globe = sphere(1.2);
const bands = union(...[0.42, -0.1, -0.55].map((y, i) => intersect(sphere(1.215), box([3, 0.16 + 0.05 * i, 3]).at(0, y, 0)))).tone(0.3);
const ring = subtract(cylinder(2.25, 0.05), cylinder(1.55, 0.2));
const moon = sphere(0.22).at(-2.3, 1.15, -0.4);

export const scene: Scene = {
  parts: [union(globe, bands, ring).rotate(16, 0, -25), moon],
  light: "upper-right",
};
