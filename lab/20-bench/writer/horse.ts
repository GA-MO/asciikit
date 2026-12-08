import { capsule, union, type Scene, type Vec3 } from "../../../skill/lib/scene.ts";
import { quadruped } from "../../../skill/lib/scene.ts";

export const prompt = "a chrome stallion mid-gallop, rim lit";

const horse = quadruped("horse", { pose: "gallop", phase: 0.35, view: { yaw: -15, pitch: 4 } });

const lift = (p: Vec3, x: number, y: number): Vec3 => [p[0] + x, p[1] + y, p[2]];

const mane = union(
  capsule(lift(horse.at("head"), 0.06, 0.02), lift(horse.at("neck2"), 0.09, 0.07), 0.05, 0.07),
  capsule(lift(horse.at("neck2"), 0.09, 0.07), lift(horse.at("neck"), 0.14, 0.09), 0.07, 0.05),
).tone(0.35);

const tail = capsule(horse.at("tailTip"), lift(horse.at("tailTip"), 0.32, -0.08), 0.06, 0.03).tone(0.35);

export const scene: Scene = {
  parts: [union(horse.body.tone(1), mane, tail).gloss()],
  light: "upper-left",
  tone: { ambient: 0.14, rim: 1.3, gamma: 1.3 },
  cols: 116,
  aspect: 1.5,
};
