import { capsule, quadruped, union, type Scene } from "../lib/scene.ts";

export const prompt = "A stallion cast in pale bronze, caught mid-gallop and circling on the spot: arched neck, a mane and a heavy tail streaming, the muscles of the shoulder and haunch catching the light. Key light from the upper left, a rim light behind tracing the silhouette on a dark field. Mood: power and speed, a museum bronze come alive.";

export const scene = (t: number): Scene => {
  const r = quadruped("horse", { pose: "gallop", phase: 2 * t });
  const mane = union(
    capsule(r.at("head", [0.05, 0.07, 0]), r.at("neck2", [0.07, 0.07, 0]), 0.035, 0.045),
    capsule(r.at("neck2", [0.07, 0.07, 0]), r.at("neck", [0.12, 0.12, 0]), 0.045, 0.05),
    capsule(r.at("neck", [0.12, 0.12, 0]), r.at("chest", [0.05, 0.2, 0]), 0.05, 0.035),
  );
  const tail = union(capsule(r.at("tail"), r.at("tail2"), 0.05, 0.06), capsule(r.at("tail2"), r.at("tail3"), 0.06, 0.055), capsule(r.at("tail3"), r.at("tailTip"), 0.055, 0.02));
  return {
    parts: [union(r.body, mane.tone(0.5), tail.tone(0.5)).rotate(0, -30 + 360 * t, 0)],
    light: "upper-left",
    tone: { ambient: 0.12, rim: 0.8 },
    cols: 110,
    aspect: 1.35,
  };
};
