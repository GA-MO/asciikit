import { box, intersect, pyramid, union, type Scene } from "../../lib/scene.ts";

export const prompt = "A brilliant-cut gemstone floating point-down in a square frame, sixteen facets around the crown and pavilion, its flat table just tipped toward camera. Frontal light on the crown, and the pavilion lit from within so each lower facet glows at its own strength; every facet edge inked. Crisp jeweller's-window clarity.";

const facets = (base: number, height: number) => intersect(...[0, 22.5, 45, 67.5].map((a) => pyramid(base, height).rotate(0, a, 0)));
const crown = intersect(facets(2.6, 1.3), box([3, 0.55, 3]).at(0, -0.37, 0)).at(0, 0.37, 0);
const pavilion = facets(2.6, 2.1).rotate(180, 0, 0).at(0, -1.05, 0).glow(0.45);

export const scene: Scene = {
  parts: [union(crown, pavilion).scale(1.2).rotate(14, 30, 0)],
  light: "front",
  tone: { exposure: -0.25 },
  edges: true,
  cols: 110,
  aspect: 1.15,
};
