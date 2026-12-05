import { box, capsule, cylinder, ground, intersect, smoothUnion, sphere, subtract, torus, union, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A still life on a round table seen from slightly above: a tall glass bottle at the back left, a bowl with two fruits at the back right, a pear in front of it, a small glossy box and a glossy ring at the front, lit from the upper left.";

const bottle = smoothUnion(capsule([0, 0.36, 0], [0, 0.95, 0], 0.36), cylinder(0.12, 0.84, 0.04).at(0, 1.55, 0), 0.18).glass().at(-0.85, 0, -0.55);
const bowl = intersect(subtract(sphere(0.67), sphere(0.57)), box([1.6, 0.52, 1.6]).at(0, -0.36, 0)).at(0.55, 0.62, -0.75);
const fruit = union(sphere(0.24).at(0.4, 0.62, -0.75), sphere(0.2).at(0.75, 0.6, -0.85).tone(0.65));
const pear = union(smoothUnion(sphere(0.3).at(0, 0.3, 0), sphere(0.19).at(0, 0.66, 0), 0.18), capsule([0, 0.82, 0], [0.05, 0.98, 0], 0.03).tone(0.3)).at(1.15, 0, 0.2);
const cube = box([0.52, 0.52, 0.52], 0.05).tone(0.55).gloss().rotate(0, 28, 0).at(-0.05, 0.26, 0.35);
const ring = torus(0.24, 0.07).gloss().at(-0.55, 0.07, 0.55);

export const scene: Scene = {
  parts: [union(bottle, bowl, fruit, pear, cube, ring, ground(2.1).at(0.1, 0, -0.3)).rotate(19, 0, 0)],
  light: "upper-left",
  fov: 45,
  cols: 140,
};
