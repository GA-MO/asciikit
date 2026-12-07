import { quadruped, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A red deer stag standing alert in three-quarter view, head raised under a full crown of antlers, slender legs planted. Key light from the upper left, a rim light behind, dark field.";

const r = quadruped("deer", { pose: "stand", joints: { neck: 10, head: -4 }, view: { yaw: -30, pitch: 6 } });

export const scene: Scene = {
  parts: [r.body],
  light: "upper-left",
  tone: { ambient: 0.14, rim: 0.9 },
  cols: 120,
  aspect: 1.05,
};
