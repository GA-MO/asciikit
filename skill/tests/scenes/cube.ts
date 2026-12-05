import { box, type Scene } from "../../lib/scene.ts";

export const prompt = "a cube with slightly rounded edges showing three faces";

export const scene: Scene = {
  parts: [box([2, 2, 2], 0.12).rotate(0, 45, 0).rotate(35.26, 0, 0)],
  light: "faces",
  edges: true,
};
