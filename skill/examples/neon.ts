import { box, capsule, text3d, union, type Scene } from "../lib/scene.ts";

export const prompt = "A neon sign that reads OPEN LATE, glowing tubes on a black backing plate hung from two rods, seen almost straight on. Flat frontal light so the plate stays dark and the letters carry the picture; rain-soaked city night.";

const plate = box([6.6, 1.5, 0.18], 0.08).tone(0);
const words = text3d("OPEN LATE", { size: 0.85, depth: 0.25 }).at(0, 0, 0.22).glow(1);
const rods = union(capsule([-2.4, 0.75, 0], [-2.4, 1.6, 0], 0.05), capsule([2.4, 0.75, 0], [2.4, 1.6, 0], 0.05)).tone(0.4);

export const scene: Scene = {
  parts: [union(plate, words, rods).rotate(4, -12, 0)],
  light: "front-flat",
  tone: { contrast: 1.2 },
};
