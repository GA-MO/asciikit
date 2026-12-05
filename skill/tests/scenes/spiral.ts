import { smoothUnion, sphere, type Scene } from "../../lib/scene.ts";

export const prompt = "many balls arranged in a rising spiral";

const count = 22, sweep = 3.4 * Math.PI;
const beads = Array.from({ length: count }, (_, i) => {
  const t = i / (count - 1), a = t * sweep, r = 0.2 + 1.45 * t;
  return sphere(0.12 + 0.3 * t).at(r * Math.cos(a), r * Math.sin(a) + 0.6 * t, 0);
});

export const scene: Scene = {
  parts: [smoothUnion(...beads, 0.1).rotate(-15, 10, 0)],
};
