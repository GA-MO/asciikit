import { hand, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A clenched human fist raised toward the viewer, knuckles and the folded thumb in light. Key light from the upper left, a rim light behind, dark field.";

export const scene: Scene = {
  parts: [hand({ pose: "fist", forearm: 0.2, joints: { "arm.yaw": -15 } }).body],
  light: "upper-left",
  tone: { ambient: 0.14, rim: 0.9 },
  cols: 120,
  aspect: 0.85,
};
