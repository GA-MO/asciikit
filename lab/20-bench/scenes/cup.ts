import { cone, cylinder, subtract, torus, union, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A coffee cup with a handle on a saucer, seen from slightly above, the coffee a dark disc.";

const saucer = cone(1.1, 0.18, 1.5).at(0, -0.09, 0);
const cup = subtract(cone(0.6, 1.3, 0.8).at(0, 0.65, 0), cone(0.52, 1.2, 0.72).at(0, 0.75, 0));
const coffee = cylinder(0.69, 0.05).at(0, 1.1, 0).tone(0.1);
const handle = torus(0.35, 0.1).rotate(90, 0, 0).at(0.85, 0.7, 0);

export const scene: Scene = {
  parts: [union(saucer, cup, coffee, handle).rotate(15, -25, 0)],
  cols: 96,
};
