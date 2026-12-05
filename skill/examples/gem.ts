import { box, intersect, pyramid, union, type Scene } from "../lib/scene.ts";

export const prompt = "A brilliant-cut gemstone floating point-down, table just tipped toward camera, lit from the front so each facet catches its own highlight, every facet edge inked. Crisp jeweller's-window clarity.";

const eight = (base: number, height: number) => intersect(pyramid(base, height), pyramid(base, height).rotate(0, 45, 0));
const crown = intersect(eight(2.6, 1.3), box([3, 0.55, 3]).at(0, -0.37, 0)).at(0, 0.37, 0);
const pavilion = eight(2.6, 2.1).rotate(180, 0, 0).at(0, -1.05, 0);

export const scene: Scene = {
  parts: [union(crown, pavilion).scale(1.2).rotate(9, 22, 0)],
  light: "front",
  edges: true,
};
