import { capsule, torus, type Scene } from "../../lib/scene.ts";

export const prompt = "a thick ring tilted toward the viewer, with a thin straight line crossing the frame behind it";

const ring = torus(1, 0.32).rotate(0, 0, 20.05).rotate(60.16, 0, 0);
const line = capsule([-2.4, -1.9, -0.3], [2.4, 1.9, 0.3], 0.03).glow(0.5);

export const scene: Scene = {
  parts: [ring],
  bleed: [line],
};
