import { capsule, torus, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A thick ring tilted toward the viewer, a bright rim on its upper edge and a deep shadow below, with a hairline crossing behind it, drawn in half blocks.";

const ring = torus(1, 0.32).rotate(0, 0, 20.05).rotate(60.16, 0, 0);
const line = capsule([-2.4, -1.9, -0.3], [2.4, 1.9, 0.3], 0.03).glow(0.5);

export const scene: Scene = {
  parts: [ring],
  bleed: [line],
  light: "upper-left",
  look: "blocks",
  cols: 64,
};
