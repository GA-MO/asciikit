import { box, cylinder, intersect, sphere, subtract, union, type Scene } from "../lib/scene.ts";

export const prompt = "A ringed gas giant filling a wide frame, tilted 20 degrees and tipped toward camera so the ring opens into a wide ellipse, its thin ring system split by a dark gap and casting a shadow on the globe, sweeping in front of the globe and behind it, two soft cloud bands across the face. Key light from the left so a crescent of day falls across the globe and the night side opens into space; cinematic, deep-space stillness.";

const globe = sphere(1.45);
const band = (y: number, h: number, t: number) => intersect(sphere(1.462), box([3, h, 3]).at(0, y, 0)).tone(t);
const bands = union(band(0.55, 0.24, 0.5), band(-0.3, 0.36, 0.45));
const outer = subtract(cylinder(2.55, 0.03), cylinder(2.25, 0.2)).tone(0.7);
const inner = subtract(cylinder(2.15, 0.03), cylinder(1.8, 0.2));

export const scene: Scene = {
  parts: [union(globe, bands, outer, inner).rotate(28, 0, -20)],
  light: "side",
  tone: { ambient: 0.18, exposure: -0.1, contrast: 0.9, floor: 0.06 },
  cols: 140,
  aspect: 1.7,
};
