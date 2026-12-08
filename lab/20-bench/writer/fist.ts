import { mesh, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "a clenched fist raised, dramatic light";

const fist = mesh("hand", { pose: "fist", view: { yaw: -15 } });

export const scene: Scene = {
  parts: [fist.body],
  light: "upper-left",
  tone: { ambient: 0.1, rim: 0.9, contrast: 1.25 },
  cols: 112,
  aspect: 0.85,
};
