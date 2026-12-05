import { text3d, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "The word ARC in big capitals extruded deep, turned a little to the left and seen from slightly above, the light raking the left faces.";

export const scene: Scene = {
  parts: [text3d("ARC", { depth: 0.5, weight: 0.08 }).rotate(6, -16, 0)],
  light: "front-flat",
  cols: 120,
};
