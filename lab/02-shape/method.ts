import { canonicalField } from "../canonical.ts";
import { gridFor } from "../core/frame.ts";
import { runCli, type Method } from "../core/method.ts";
import { glyphTable } from "./glyphs.ts";
import { CONTRAST, LAYOUT_12, LAYOUT_6, NO_CONTRAST, TONE_RAMP, shapeMatcher, type Contrast, type Gate, type Layout, type Matcher } from "./shape.ts";

export const EDGE_SET = " .,:;'\"`-_~=+*/\\|()<>^";

const grid = gridFor("spaced", 64);
const matchers = new Map<string, Promise<Matcher>>();
const matcher = (key: string, chars: string | undefined, layout: Layout, contrast: Contrast, gate: Gate = "every") => {
  let m = matchers.get(key);
  if (!m) {
    m = glyphTable("spaced", chars === undefined ? undefined : [...new Set([...chars, ...TONE_RAMP])].join("")).then((t) => shapeMatcher(t, layout, contrast, gate, chars ?? t.chars));
    matchers.set(key, m);
  }
  return m;
};

export const hybridMatcher = () => matcher("hyb", EDGE_SET, LAYOUT_6, CONTRAST, "silhouette");

export const method: Method = {
  id: "02-shape",
  title: "Shape matching",
  timed: "mapper",
  variants: [
    { id: "ascii6c", label: "95 ASCII · 6 regions · contrast", render: async (s) => (await matcher("a6c", undefined, LAYOUT_6, CONTRAST))(await canonicalField(s, grid)) },
    { id: "ascii6", label: "95 ASCII · 6 regions · no contrast", render: async (s) => (await matcher("a6", undefined, LAYOUT_6, NO_CONTRAST))(await canonicalField(s, grid)) },
    { id: "ascii12c", label: "95 ASCII · 12 regions · contrast", render: async (s) => (await matcher("a12c", undefined, LAYOUT_12, CONTRAST))(await canonicalField(s, grid)) },
    { id: "hybrid", label: "ramp inside · shape-matched silhouette", render: async (s) => (await hybridMatcher())(await canonicalField(s, grid)) },
  ],
};

if (import.meta.main) await runCli(method, import.meta.dir);
