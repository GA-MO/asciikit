import { box, cylinder, ellipsoid, intersect, subtract, union, type Scene, type Shape } from "../../../skill/lib/scene.ts";

export const prompt = "Saturn in a wide frame, its rings opened into a long ellipse that sweeps in front of the globe and behind it: the faint inner ring, the bright main ring split from the outer ring by a dark gap, cloud bands across an oblate globe. Key light from the left so a crescent of day falls across the planet and the night side and the far ring sink into space. Cinematic deep-space stillness.";

const R = 0.45, RH = 0.006;
const ring = (r0: number, r1: number, t: number): Shape => subtract(cylinder(r1 * R, RH), cylinder(r0 * R, RH * 4)).tone(t).glow(0.4 * t);
const globe = ellipsoid([R, R * 0.9, R]);
const band = (lat: number, h: number, t: number) => intersect(ellipsoid([R * 1.006, R * 0.906, R * 1.006]), box([3 * R, h * R * 0.9, 3 * R]).at(0, lat * R * 0.9, 0)).tone(t);
const bands = union(band(0.3, 0.2, 0.55), band(-0.28, 0.18, 0.6), band(0.58, 0.12, 0.75), band(-0.58, 0.12, 0.78), band(0.86, 0.22, 0.7), band(-0.86, 0.22, 0.7));
const rings = union(ring(1.24, 1.53, 0.3), ring(1.53, 1.7, 1), ring(1.7, 1.78, 0.85), ring(1.78, 1.94, 1), ring(2.06, 2.18, 0.85), ring(2.2, 2.27, 0.8));

export const scene: Scene = {
  parts: [union(globe, bands, rings).rotate(-0.4 * 57.2958, 0, 0).rotate(0, 0, 0.3 * 57.2958).rotate(0, -18, 0)],
  light: "upper-left",
  tone: { ambient: 0.1, exposure: 0.5, rim: 0.4 },
  cols: 130,
  aspect: 1.65,
};
