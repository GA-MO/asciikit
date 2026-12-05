import { capsule, text3d, union, type Scene, type Vec3 } from "../lib/scene.ts";

export const prompt = "A neon sign that reads OPEN inside a rounded neon border, every tube haloed in its own light,, hung from two thin rods, seen almost straight on in a wide banner frame. The tubes carry the picture: flat frontal light, no backing plate, just glowing glass against the night. Rain-soaked city mood.";

const W = 3.0, H = 1.3, R = 0.4;
const corner = (cx: number, cy: number, from: number) =>
  Array.from({ length: 4 }, (_, i) => {
    const a = ((from + i * 22.5) * Math.PI) / 180, b = ((from + (i + 1) * 22.5) * Math.PI) / 180;
    const p = (t: number): Vec3 => [cx + R * Math.cos(t), cy + R * Math.sin(t), 0];
    return capsule(p(a), p(b), 0.055);
  });
const border = union(
  capsule([-W + R, H, 0], [W - R, H, 0], 0.055),
  capsule([-W + R, -H, 0], [W - R, -H, 0], 0.055),
  capsule([-W, H - R, 0], [-W, -H + R, 0], 0.055),
  capsule([W, H - R, 0], [W, -H + R, 0], 0.055),
  ...corner(W - R, H - R, 0),
  ...corner(-W + R, H - R, 90),
  ...corner(-W + R, -H + R, 180),
  ...corner(W - R, -H + R, 270),
).glow(0.7);
const words = text3d("OPEN", { size: 1.5, depth: 0.1 }).glow(1);
const rods = union(capsule([-1.8, H, -0.1], [-1.8, H + 0.8, -0.1], 0.045), capsule([1.8, H, -0.1], [1.8, H + 0.8, -0.1], 0.045)).tone(0.5);

export const scene: Scene = {
  parts: [union(border, words, rods).rotate(4, 0, 0)],
  light: "front-flat",
  cols: 140,
  aspect: 1.9,
};
