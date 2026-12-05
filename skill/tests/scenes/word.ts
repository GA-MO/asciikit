import { text3d, type Scene } from "../../lib/scene.ts";

export const prompt = "the word ascii in heavy 3D letters";

export const scene: Scene = {
  parts: [text3d("ascii", { depth: 0.35 }).rotate(4, -10, 0)],
  light: "front-flat",
};
