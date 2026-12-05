import { canonicalField } from "../canonical.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import { blockArt, brailleArt, halfBlockArt } from "./unicode.ts";

const tight = gridFor("tight", 64), braille = gridFor("braille", 64);

export const method: Method = {
  id: "05-unicode",
  title: "Unicode sets",
  timed: "mapper",
  variants: [
    { id: "braille", label: "braille · 2×4 dots per cell", render: async (s) => brailleArt(await canonicalField(s, braille)) },
    { id: "blocks", label: "shade blocks ░▒▓█", render: async (s) => blockArt(await canonicalField(s, tight)) },
    { id: "half", label: "half blocks ▀▄ · two colours per cell", render: async (s) => halfBlockArt(await canonicalField(s, tight)) },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
