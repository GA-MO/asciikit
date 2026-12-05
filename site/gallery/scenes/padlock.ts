import { box, capsule, cylinder, subtract, torus, intersect, union, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A heavy padlock facing the viewer, turned a little to the right: a rounded steel body with a dark keyhole and a thick curved shackle above it. Point light from the upper left; the shackle casts a shadow onto the body's top. Mood: solid, secure, product-shot clean.";

const shackleArc = intersect(torus(0.62, 0.16).rotate(90, 0, 0), box([2, 1, 1]).at(0, 0.5, 0));
const legs = union(capsule([-0.62, 0, 0], [-0.62, -0.5, 0], 0.16), capsule([0.62, 0, 0], [0.62, -0.5, 0], 0.16));
const shackle = union(shackleArc, legs).at(0, 0.55, 0);
const body = box([1.9, 1.5, 0.7], 0.18).gloss().at(0, -0.6, 0);
const hole = union(cylinder(0.14, 0.4).rotate(90, 0, 0).at(0, -0.45, 0.36), box([0.12, 0.36, 0.4]).at(0, -0.72, 0.36)).tone(0);

export const scene: Scene = {
  parts: [union(shackle, subtract(body, hole), hole).rotate(4, -14, 0)],
  light: "upper-left",
  cols: 56,
  aspect: 1,
};
