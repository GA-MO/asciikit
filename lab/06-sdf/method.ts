import { densityArt, RAMP_V0 } from "../01-density/density.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import { renderSdf, shapeOf } from "./sdf.ts";

const grid = gridFor("spaced", 64);

export const method: Method = {
  id: "06-sdf",
  title: "SDF raymarch",
  timed: "render",
  variants: [
    { id: "point", label: "point light · soft shadow · AO · ramp .:-=+*#%@", render: async (s) => densityArt(renderSdf(await shapeOf(s), grid), RAMP_V0) },
    { id: "directional", label: "directional light (what v0 rejected)", render: async (s) => densityArt(renderSdf(await shapeOf(s), grid, 0, "directional"), RAMP_V0) },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
