import { capsule, ellipsoid, sphere, union, type Scene } from "../../lib/scene.ts";

export const prompt = "two cherries joined at the stem";

const cherry = sphere(0.75).at(0.85, -0.9, 0);
const stem = capsule([0.75, -0.2, 0], [0.05, 1.4, 0], 0.11, 0.07);
const leaf = ellipsoid([0.7, 0.22, 0.35]).rotate(0, 0, 25).at(0.6, 1.5, 0).tone(0.6);

export const scene: Scene = {
  parts: [union(cherry, stem).mirrorX(), leaf],
};
