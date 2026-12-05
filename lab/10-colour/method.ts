import { hybridMatcher } from "../02-shape/method.ts";
import { canonicalField } from "../canonical.ts";
import { withPaint, type Paint } from "../core/art.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method, type Variant } from "../core/method.ts";

const grid = gridFor("spaced", 64);
const paint = (id: Paint, label: string): Variant => ({ id, label, render: async (s) => withPaint((await hybridMatcher())(await canonicalField(s, grid)), id) });

export const method: Method = {
  id: "10-colour",
  title: "Colour",
  timed: "mapper",
  variants: [
    paint("grey", "grey levels (lightness per character)"),
    paint("accent", "grey + one warm accent on the highlights"),
    paint("alpha", "one white, opacity per character"),
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
