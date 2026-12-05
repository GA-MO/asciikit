import { capsule, cone, cylinder, subtract, torus, union, type Scene, type Vec3 } from "../../lib/scene.ts";

export const prompt = "A double espresso in a tulip cup on its saucer, three-quarter view tipped to show the dark crema, two ribbons of steam curling up. Soft frontal light; quiet early-morning mood.";

const saucer = cone(1.1, 0.16, 1.6).at(0, -0.08, 0);
const cup = subtract(cone(0.5, 1.15, 0.82).at(0, 0.6, 0), cone(0.42, 1.1, 0.74).at(0, 0.68, 0));
const crema = cylinder(0.73, 0.04).at(0, 1.02, 0).tone(0.15);
const handle = torus(0.3, 0.09).rotate(90, 0, 0).at(0.86, 0.62, 0);

const wisp = (x: number, phase: number) => {
  const at = (t: number): Vec3 => [x + 0.18 * Math.sin(phase + t * 7), 1.25 + 1.5 * t, 0.15 * Math.cos(phase + t * 5)];
  return union(...Array.from({ length: 10 }, (_, i) => capsule(at(i / 10), at((i + 1) / 10), 0.09 - 0.05 * (i / 10))));
};

export const scene: Scene = {
  parts: [union(saucer, cup, crema, handle, union(wisp(-0.2, 0), wisp(0.25, 2)).glow(0.45)).rotate(18, -25, 0)],
  light: "front",
};
