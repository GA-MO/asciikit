import { box, capsule, extrude, sphere, union, type Scene, type Vec2 } from "../../lib/scene.ts";

export const prompt = "A retro arcade cabinet in three-quarter view: overhanging lit marquee, glowing screen set back on a slope, a ball-top joystick on a control deck that juts forward. Even light from the upper left so every flat panel holds its own tone, edges inked. Mood: late-night arcade nostalgia.";

const side: Vec2[] = [[-0.6, -1.8], [-0.6, 1.8], [0.45, 1.8], [0.5, 1.3], [0.2, 0.45], [0.25, -0.15], [0.75, -0.3], [0.7, -0.55], [0.3, -0.65], [0.3, -1.8]];
const cabinet = extrude(side, 1.7).rotate(0, -90, 0);
const marquee = box([1.5, 0.38, 0.06]).rotate(-6, 0, 0).at(0, 1.55, 0.49).glow(1);
const screen = box([1.3, 0.85, 0.06]).rotate(-19, 0, 0).at(0, 0.87, 0.37).tone(0).glow(0.75);
const stick = union(capsule([0, -0.3, 0.5], [0, 0.05, 0.5], 0.075), sphere(0.2).at(0, 0.12, 0.5)).tone(0.1);
const coin = box([0.5, 0.35, 0.06]).at(0, -1.1, 0.32).tone(0.15);

export const scene: Scene = {
  parts: [union(cabinet, marquee, screen, stick, coin).rotate(0, -42, 0).rotate(8, 0, 0)],
  light: "faces",
  edges: true,
};
