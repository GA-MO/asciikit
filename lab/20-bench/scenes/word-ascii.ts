import { text3d, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "The word ascii in heavy lowercase 3D letters, turned nearly to face the camera, lit from the upper left.";

export const scene: Scene = {
  parts: [text3d("ascii", { depth: 0.35 }).rotate(4, -10, 0)],
  light: "front-flat",
  cols: 96,
};
