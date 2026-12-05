import { capsule, union, type Scene, type Vec3 } from "../../../skill/lib/scene.ts";

export const prompt = "A thick polished tube bent into an infinity sign, one lobe crossing over the other at the centre, tipped toward the viewer in a wide frame. Point light from the upper left: a long highlight runs along the tube, the far side of each lobe rolls into shadow. Mood: calm, endless, exact.";

const at = (t: number): Vec3 => [2 * Math.cos(t) / (1 + Math.sin(t) ** 2), 2 * Math.sin(t) * Math.cos(t) / (1 + Math.sin(t) ** 2), 0.35 * Math.sin(t)];
const N = 72;
const tube = union(...Array.from({ length: N }, (_, i) => capsule(at((i / N) * 2 * Math.PI), at(((i + 1) / N) * 2 * Math.PI), 0.34)));

export const scene: Scene = {
  parts: [tube.gloss().rotate(28, 0, 0)],
  light: "upper-left",
  tone: { ambient: 0.14 },
  cols: 100,
  aspect: 2,
};
