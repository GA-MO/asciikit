import { text3d, type Scene } from "../../lib/scene.ts";

export const prompt = "the word ASCII in heavy 3D letters";

export const scene: Scene = {
  parts: [text3d("ASCII", { depth: 0.35 }).rotate(6, -14, 0)],
  light: "front-flat",
};
