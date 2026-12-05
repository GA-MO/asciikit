import { densityArt, RAMP_V0 } from "../01-density/density.ts";
import { edgeArt } from "../03-edge/edge.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import { vectorField } from "./vector.ts";

const grid = gridFor("spaced", 64);

export const method: Method = {
  id: "08-vector",
  title: "2D vector (SVG) and type",
  timed: "field",
  variants: [
    { id: "svg", label: "hand-drawn SVG, gradients for light · ramp .:-=+*#%@", render: async (s) => densityArt(await vectorField(s, grid), RAMP_V0) },
    { id: "svg-edge", label: "same SVG · edge glyphs on outlines", render: async (s) => edgeArt(await vectorField(s, grid)) },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
