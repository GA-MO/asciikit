import { box, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A cube with slightly rounded edges seen isometric, three faces in three tones: top brightest, left middle, right darkest, the edges drawn.";

export const scene: Scene = {
  parts: [box([2, 2, 2], 0.12).rotate(0, 45, 0).rotate(35.26, 0, 0)],
  light: "faces",
  edges: true,
  cols: 96,
};
