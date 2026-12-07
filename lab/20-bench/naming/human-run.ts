import { mesh, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A sprinter in full stride seen from the side, front knee driving up, arms pumping. Key light from the upper left, a rim light behind, dark field.";

export const scene: Scene = {
  parts: [mesh("human", { pose: "run", phase: 0.25, view: { yaw: -80 } }).body],
  light: "upper-left",
  tone: { ambient: 0.14, rim: 0.9 },
  cols: 120,
  aspect: 0.85,
};
