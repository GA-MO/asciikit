import { sphere, type Scene } from "../../lib/scene.ts";

export const prompt = "a single smooth ball lit from the upper left";

export const scene: Scene = {
  parts: [sphere(1)],
};
