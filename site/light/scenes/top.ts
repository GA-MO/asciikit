import { type Scene } from "../../../skill/lib/scene.ts";
import { FRAME, skull } from "../subject.ts";

export const prompt = "The same human skull under a single spotlight straight overhead: light pours over the dome and the brow while the sockets sink into black and the jaw fades into the dark below. Mood: brooding, mysterious, an interrogation room.";

export const scene: Scene = {
  parts: [skull()],
  light: "top",
  tone: { ambient: 0.24, key: 1.8, contrast: 1.15, gamma: 1.5 },
  ...FRAME,
};
