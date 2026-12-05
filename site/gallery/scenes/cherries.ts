import { capsule, ellipsoid, sphere, union, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "Two ripe cherries hanging from one forked stem with a single leaf, seen face-on in a landscape frame. Glossy skins under a point light from the upper left: a hot highlight on each fruit, the lower curve rolling into shadow. Mood: a still life printed small and exact.";

const cherry = sphere(0.78).gloss().at(0.9, -0.95, 0);
const stem = capsule([0.8, -0.22, 0], [0.05, 1.45, 0], 0.13, 0.1);
const leaf = ellipsoid([0.78, 0.24, 0.36]).rotate(0, 0, 24).at(0.68, 1.56, 0).tone(0.55);

export const scene: Scene = {
  parts: [union(cherry, stem).mirrorX(), leaf],
  light: "upper-left",
  cols: 64,
};
