import { type Scene } from "../../../skill/lib/scene.ts";
import { FRAME, skull } from "../subject.ts";

export const prompt = "The same human skull struck by one hard light low from the left: the near half carved bright, the other half falling into deep black shadow. High contrast, no fill light. Mood: dramatic, severe, a still life by candle in a dark room.";

export const scene: Scene = {
  parts: [skull()],
  light: "side",
  tone: { ambient: 0, key: 1.5, contrast: 1.6, floor: 0.08 },
  ...FRAME,
};
