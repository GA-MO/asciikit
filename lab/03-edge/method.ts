import { canonicalField } from "../canonical.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import { edgeArt } from "./edge.ts";

const grid = gridFor("spaced", 64);

export const method: Method = {
  id: "03-edge",
  title: "Edge glyphs",
  timed: "mapper",
  variants: [
    { id: "sobel", label: "Sobel on depth, normals, coverage · ramp inside", render: async (s) => edgeArt(await canonicalField(s, grid)) },
    { id: "outline", label: "lower threshold · more edges", render: async (s) => edgeArt(await canonicalField(s, grid), 0.12) },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
