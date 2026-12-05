import { capsule, torus, type Scene } from "../../lib/scene.ts";

export const prompt = "a thick ring tilted toward the viewer, with a thin straight line crossing the frame behind it";

const ring = torus(1, 0.32).rotate(62, 0, -20);
const line = capsule([-2.6, -1.9, -0.6], [2.6, 1.9, -0.6], 0.035).glow(0.5);

export const scene: Scene = {
  parts: [ring, line],
};
