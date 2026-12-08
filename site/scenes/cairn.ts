import { ellipsoid, ground, union, type Scene } from "../../skill/lib/scene.ts";

export const prompt = "A cairn of five river stones balanced on a pale floor, the largest at the bottom, each smaller one tilted a little, soft window light from the upper left, long shadow to the right.";

const stones = union(
  ellipsoid([1.0, 0.36, 0.78]).rotate(0, 20, -3).at(0, 0.36, 0),
  ellipsoid([0.78, 0.31, 0.62]).rotate(4, -15, 6).at(0.08, 0.98, 0.02).tone(0.82),
  ellipsoid([0.6, 0.27, 0.48]).rotate(-3, 35, -8).at(-0.05, 1.53, 0.04).tone(0.92),
  ellipsoid([0.44, 0.22, 0.36]).rotate(5, 5, 9).at(0.05, 2.0, 0).tone(0.75),
  ellipsoid([0.3, 0.17, 0.26]).rotate(0, -25, -6).at(0.02, 2.37, 0.02).tone(0.88),
);

export const scene: Scene = {
  parts: [union(stones, ground(4)).rotate(14, -10, 0)],
  light: "upper-left",
  tone: { ambient: 0.18, gamma: 1.1 },
  cols: 80,
  aspect: 0.8,
};
