import { capsule, quadruped, union, type Scene, type Vec3 } from "../lib/scene.ts";

export const prompt = "A stallion in polished chrome at full gallop, seen three-quarter from the left: the neck stretched forward, the forelegs reaching and folding at the knee, the hind legs driving from the hock, a mane and a heavy tail streaming behind. Key light from the upper left sliding along the steel, a strong rim light tracing the silhouette on a dark field. Mood: speed and weight, a museum bronze come alive.";

const chain = (points: Vec3[], radii: number[]) => union(...points.slice(1).map((p, i) => capsule(points[i]!, p, radii[i]!, radii[i + 1]!)));
const past = (a: Vec3, b: Vec3, k: number): Vec3 => [b[0] + (b[0] - a[0]) * k, b[1] + (b[1] - a[1]) * k, b[2] + (b[2] - a[2]) * k];

export const scene = (t: number): Scene => {
  const r = quadruped("horse", { pose: "gallop", phase: t, view: { yaw: -12, pitch: 5 } });
  const tip = r.at("tailTip"), dock = r.at("tail3");
  const tail = chain([r.at("tail", [0.02, 0.01, 0]), r.at("tail2"), dock, tip, past(dock, tip, 0.5)], [0.03, 0.05, 0.058, 0.045, 0.012]);
  const mane = chain([r.at("head", [0.03, 0.05, 0]), r.at("neck2", [0.05, 0.08, 0]), r.at("neck", [0.09, 0.13, 0]), r.at("chest", [0.02, 0.19, 0])], [0.018, 0.028, 0.03, 0.015]);
  return {
    parts: [union(r.body, mane.tone(0.8), tail.tone(0.8)).gloss()],
    light: "upper-left",
    tone: { ambient: 0.1, rim: 1.3, gamma: 1.3, exposure: 0.4 },
    cols: 150,
    aspect: 1.75,
  };
};
