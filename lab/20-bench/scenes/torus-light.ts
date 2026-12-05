import { capsule, torus, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A thick ring tilted toward the viewer so its hole reads as an ellipse, lit from the upper left, with a hairline crossing the whole frame from lower left to upper right behind it.";

const ring = torus(1, 0.32).rotate(0, 0, 20.05).rotate(60.16, 0, 0);
const line = capsule([-2.4, -1.9, -0.3], [2.4, 1.9, 0.3], 0.03).glow(0.5);

export const scene: Scene = {
  parts: [ring],
  bleed: [line],
  light: "upper-left",
  tone: { ambient: 0.04, contrast: 1.8 },
  cols: 64,
};
