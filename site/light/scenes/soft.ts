import { type Scene } from "../../../skill/lib/scene.ts";
import { FRAME, skull } from "../subject.ts";

export const prompt = "A human skull seen almost face-on, turned slightly to the left, lit softly and evenly from the front like an overcast studio. Low contrast, pale and open, every socket and tooth readable, no hard shadows. Mood: calm, clinical, an anatomy study.";

export const scene: Scene = {
  parts: [skull()],
  light: "front-flat",
  tone: { ambient: 0.3, key: 0.7, contrast: 0.75, gamma: 1.15 },
  ...FRAME,
};
