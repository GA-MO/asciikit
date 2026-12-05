import { box, cylinder, text3d, type Scene } from "../../lib/scene.ts";

export const prompt = "a shop sign that says OPEN";

const board = box([3.4, 1.3, 0.2], 0.08).tone(0);
const word = text3d("OPEN", { size: 0.75, depth: 0.4 }).at(0, 0, 0.25);
const post = cylinder(0.12, 1.4).at(0, -1.35, 0);
const foot = box([1, 0.2, 0.6], 0.05).at(0, -2.05, 0);

export const scene: Scene = {
  parts: [board, word, post, foot].map((p) => p.rotate(5, -10, 0)),
};
