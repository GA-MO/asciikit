import { torus, union, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "Two heavy polished chain links interlocked, one standing face-on, the other turned through it edge-on, in a wide frame. Point light from the upper left: a bright highlight rides the top of each link, the inner curves and the crossing fall into shadow. Mood: weight and precision, a jeweller's still.";

const a = torus(1, 0.3).rotate(90, 0, 0).rotate(0, 0, 0).at(-0.75, 0, 0);
const b = torus(1, 0.3).at(0.75, 0, 0);

export const scene: Scene = {
  parts: [union(a, b).gloss().rotate(18, -22, 0)],
  light: "upper-left",
  tone: { ambient: 0.14 },
  cols: 96,
  aspect: 1.6,
};
