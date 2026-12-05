import { box, capsule, cone, cylinder, ground, sphere, torus, union, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "Twelve plain solids (balls, boxes, rings, cylinders, cones and capsules) set out in three rows on a round floor, seen from above at an angle, lit from the upper left.";

const solids = [
  sphere(0.282).scale(1.35).rotate(0, 331.4, 0).at(-1.462, 0.381, 0.926),
  capsule([-0.182, 0, 0], [0.182, 0, 0], 0.133).scale(1.35).rotate(0, 291.2, 0).at(-0.487, 0.180, 0.926),
  cone(0.305, 0.686).scale(1.35).rotate(0, 251.1, 0).at(0.487, 0.463, 0.926),
  cylinder(0.184, 0.521, 0.025).scale(1.35).rotate(0, 211.0, 0).at(1.462, 0.352, 0.926),
  cylinder(0.214, 0.606, 0.029).scale(1.35).rotate(0, 170.9, 0).at(-1.219, 0.409, 0),
  torus(0.203, 0.079).scale(1.35).rotate(0, 130.8, 0).at(-0.244, 0.107, 0),
  box([0.517, 0.517, 0.517], 0.033).scale(1.35).rotate(0, 90.7, 0).at(0.731, 0.350, 0),
  sphere(0.381).scale(1.35).rotate(0, 50.6, 0).at(1.706, 0.514, 0),
  sphere(0.307).scale(1.35).rotate(0, 10.5, 0).at(-1.462, 0.414, -0.926),
  capsule([-0.196, 0, 0], [0.196, 0, 0], 0.143).scale(1.35).rotate(0, 330.4, 0).at(-0.487, 0.193, -0.926),
  cone(0.225, 0.507).scale(1.35).rotate(0, 290.3, 0).at(0.487, 0.343, -0.926),
  cylinder(0.199, 0.564, 0.027).scale(1.35).rotate(0, 250.2, 0).at(1.462, 0.381, -0.926),
];

export const scene: Scene = {
  parts: [union(...solids, ground(2.7).at(0, 0, -0.25)).at(0, -0.166, 0.15).rotate(26, 0, 0)],
  fov: 45,
  light: "upper-left",
  cols: 140,
};
