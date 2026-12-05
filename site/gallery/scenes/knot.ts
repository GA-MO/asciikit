import { capsule, union, type Scene, type Vec3 } from "../../../skill/lib/scene.ts";

export const prompt = "A trefoil knot of thick polished tube, one continuous loop crossing over and under itself three times, seen square-on in a wide frame and turning slowly on a turntable. Point light from the upper left with a crisp highlight riding each curve; the inner bends fall into shadow. Mood: a sculpture-hall study, calm and exact.";

const at = (t: number): Vec3 => [Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t)];
const N = 48;
const tube = union(...Array.from({ length: N }, (_, i) => capsule(at((i / N) * 2 * Math.PI), at(((i + 1) / N) * 2 * Math.PI), 0.46)));

export const scene: Scene = {
  parts: [tube.gloss().rotate(0, 0, 180).rotate(14, 0, 0)],
  light: "upper-left",
  tone: { ambient: 0.16, exposure: 0.25, gamma: 1.15 },
  cols: 110,
  aspect: 1.2,
};
