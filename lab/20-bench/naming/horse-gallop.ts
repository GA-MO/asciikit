import { capsule, quadruped, union, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A chrome stallion mid-gallop, rim lit: three-quarter side view, head on the left, neck stretched, mane and tail streaming. Key light from the upper left on a dark field.";

const r = quadruped("horse", { pose: "gallop", phase: 0.5, view: { yaw: -15, pitch: 4 } });
const mane = union(
  capsule(r.at("head", [0.05, 0.07, 0]), r.at("neck2", [0.07, 0.07, 0]), 0.035, 0.045),
  capsule(r.at("neck2", [0.07, 0.07, 0]), r.at("neck", [0.12, 0.12, 0]), 0.045, 0.05),
  capsule(r.at("neck", [0.12, 0.12, 0]), r.at("chest", [0.05, 0.2, 0]), 0.05, 0.035),
);
const tail = union(capsule(r.at("tail"), r.at("tail2"), 0.05, 0.06), capsule(r.at("tail2"), r.at("tail3"), 0.06, 0.055), capsule(r.at("tail3"), r.at("tailTip"), 0.055, 0.02));

export const scene: Scene = {
  parts: [union(r.body, mane.tone(0.5), tail.tone(0.5))],
  light: "upper-left",
  tone: { ambient: 0.14, rim: 0.9 },
  cols: 120,
  aspect: 1.5,
};
