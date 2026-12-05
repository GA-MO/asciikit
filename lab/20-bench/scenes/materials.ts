import { box, ground, sphere, union, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "Three balls in a row on a round floor: matte, glossy and glass, with a thin upright bar standing behind the glass ball, seen from slightly above, lit from the upper left.";

const matte = sphere(0.55).at(-1.35, 0.55, -0.2);
const glossy = sphere(0.55).tone(0.6).gloss().at(0, 0.55, -0.2);
const glass = sphere(0.55).glass().at(1.35, 0.55, -0.2);
const bar = box([0.26, 1.7, 0.26], 0.04).at(1.55, 0.85, -1.25);

export const scene: Scene = {
  parts: [union(matte, glossy, glass, bar, ground(2.3)).rotate(14, 0, 0)],
  light: "upper-left",
  fov: 45,
  cols: 140,
};
