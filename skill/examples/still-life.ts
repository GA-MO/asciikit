import { box, cylinder, ellipsoid, ground, sphere, union, type Scene } from "../lib/scene.ts";

export const prompt = "Drawing-class still life on a seamless floor: a plaster cube, a clear glass ball and a polished black egg, with a short column at the back. Camera a little above the table, one soft key light from the upper left laying shadows to the right. On paper the floor stays blank and the glass prints as a fine outline.";

const cube = box([1, 1, 1], 0.03).rotate(0, 28, 0).at(-1.45, 0.5, 0.25);
const glassBall = sphere(0.55).glass().at(-0.05, 0.55, -0.35);
const egg = ellipsoid([0.42, 0.58, 0.42]).tone(0.2).gloss().at(1.3, 0.58, 0.1);
const column = cylinder(0.3, 1.8, 0.04).at(-0.75, 0.9, 1.15);

export const scene: Scene = {
  parts: [union(cube, glassBall, egg, column, ground(3.2)).rotate(16, -8, 0)],
  light: "upper-left",
  cols: 110,
  aspect: 1.9,
};
