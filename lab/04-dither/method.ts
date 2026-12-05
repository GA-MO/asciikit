import { canonicalField } from "../canonical.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import { RAMP_V0 } from "../01-density/density.ts";
import { ditherArt } from "./dither.ts";

const grid = gridFor("spaced", 64);
const SHORT = " .:-=+*#";

export const method: Method = {
  id: "04-dither",
  title: "Dithering on the ramp",
  timed: "mapper",
  variants: [
    { id: "floyd", label: "Floyd–Steinberg · 10-char ramp", render: async (s) => ditherArt(await canonicalField(s, grid), RAMP_V0, "floyd") },
    { id: "bayer", label: "Bayer 4×4 · 10-char ramp", render: async (s) => ditherArt(await canonicalField(s, grid), RAMP_V0, "bayer") },
    { id: "floyd8", label: "Floyd–Steinberg · 8-char ramp", render: async (s) => ditherArt(await canonicalField(s, grid), SHORT, "floyd") },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
