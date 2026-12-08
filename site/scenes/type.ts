import { text3d, type Scene } from "../../skill/lib/scene.ts";

export const prompt = "The word ASCIIKIT as a heavy extruded logo in polished steel, letters cut square at every stroke end, turned slightly away to the right so the depth shows. A single light sweeps across from left to right and back, a highlight running along the bevels letter by letter. Dark field, graded grey, no colour.";

const word = text3d("ASCIIKIT", { size: 1, depth: 0.45, weight: 0.13 }).gloss().rotate(-6, -12, 0);

export const scene = (t: number): Scene => {
  const sweep = Math.sin(2 * Math.PI * t - Math.PI / 2);
  return {
    parts: [word],
    light: { at: [5 * sweep, 1.6, -3.2] },
    tone: { ambient: 0.16, rim: 0.9, gamma: 1.3, exposure: 0.6 },
    cols: 150,
    aspect: 3,
  };
};
