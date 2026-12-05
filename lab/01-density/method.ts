import { canonicalField } from "../canonical.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import type { SceneId } from "../scenes.ts";
import { RAMP_LONG, RAMP_V0, densityArt } from "./density.ts";

const CUSTOM: Record<SceneId, string> = {
  torus: " .:-=+*#",
  sphere: " .,:;+ox%#@",
  cube: " .:=#@",
  heart: " .:-=oO@",
  logo: " .-=+#",
  word: " .:-=*#",
  photo: " .,:;i1tfLCG08@",
};

const grid = gridFor("spaced", 64);

export const method: Method = {
  id: "01-density",
  title: "Density ramp",
  timed: "mapper",
  variants: [
    { id: "v0", label: "ramp .:-=+*#%@ (v0)", render: async (s) => densityArt(await canonicalField(s, grid), RAMP_V0) },
    { id: "long", label: "70-char ramp", render: async (s) => densityArt(await canonicalField(s, grid), RAMP_LONG) },
    { id: "custom", label: "ramp per scene", render: async (s) => densityArt(await canonicalField(s, grid), CUSTOM[s.id]) },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
