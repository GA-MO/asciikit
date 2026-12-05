import { box, sphere, subtract, union, type Scene, type Vec3 } from "../lib/scene.ts";

export const prompt = "A single white die in a square frame, seen from above at an isometric angle so three faces show: five, two and three dark pips cut into the faces, edges softly rounded. Even light from the upper left so each face holds its own flat tone, top brightest, and every edge is inked. Mood: a clean, graphic game piece.";

const S = 2, half = S / 2, pip = 0.32;
const at = (face: "top" | "left" | "front", u: number, v: number): Vec3 =>
  face === "top" ? [u, half, v] : face === "front" ? [u, v, half] : [-half, v, u];
const pips = [
  ...[[0, 0], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5]].map(([u, v]) => at("top", u!, v!)),
  ...[[-0.5, -0.5], [0, 0], [0.5, 0.5]].map(([u, v]) => at("front", u!, v!)),
  ...[[-0.5, 0.5], [0.5, -0.5]].map(([u, v]) => at("left", u!, v!)),
].map((p) => sphere(pip).at(p[0], p[1], p[2]).tone(0));

export const scene: Scene = {
  parts: [subtract(box([S, S, S], 0.08), union(...pips)).scale(1.1).rotate(0, 45, 0).rotate(35.26, 0, 0)],
  light: "faces",
  edges: true,
  tone: { ambient: 0.2, floor: 0.12 },
  cols: 100,
  aspect: 1.1,
};
