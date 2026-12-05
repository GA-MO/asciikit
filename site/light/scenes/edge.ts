import { type Scene } from "../../../skill/lib/scene.ts";
import { FRAME, skull } from "../subject.ts";

export const prompt = "The same human skull almost lost in the dark: only a thin edge of light from the upper right catches the dome, the brow and one cheekbone, the rest a near silhouette. Very low key, deep blacks. Mood: moody, nocturnal, a museum after closing.";

export const scene: Scene = {
  parts: [skull()],
  light: "upper-right",
  tone: { ambient: 0.02, key: 1.1, contrast: 2.4, exposure: -0.4, floor: 0.06 },
  ...FRAME,
};
