import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { draw } from "../../skill/lib/draw.ts";
import { loadScene } from "../../skill/scripts/load.ts";
import { directed } from "../13-hillclimb/direction.ts";
import { renderWith, toneOnly } from "../13-hillclimb/method.ts";
import { run } from "../core/platform.ts";
import { sceneById } from "../scenes.ts";
import { PAIRS } from "./bench.ts";

const DIR = import.meta.dir, SCENES = join(DIR, "..", "..", "skill", "tests", "scenes");

describe("the blind benchmark on record", () => {
  const raw: unknown = JSON.parse(readFileSync(join(DIR, "results.json"), "utf8"));
  const pairs = typeof raw === "object" && raw !== null && "pairs" in raw && Array.isArray(raw.pairs) ? raw.pairs : [];
  test("covers every pair the harness makes", () => expect(pairs.map((p: { id: string }) => p.id).sort()).toEqual(PAIRS.map((p) => p.id).sort()));
  test("the skill wins or ties every pair with every judge", () => {
    const losses = pairs.flatMap((p: { id: string; judges: Record<string, string> }) => Object.entries(p.judges).filter(([, v]) => v === "loss").map(([j]) => `${p.id} (judge ${j})`));
    expect(losses).toEqual([]);
  });
});

async function skillGlyphs(file: string) {
  const { scene } = await loadScene(join(SCENES, `${file}.ts`));
  const p = draw(scene, 64);
  if (p.kind !== "glyphs") throw new Error("expected glyphs");
  return p.modes.dark.cells.filter((c) => c !== null);
}

describe("what lost to v0 and the lab before, measured", () => {
  test("the skill's ring is as bright as v0's: mean glyph grey within 3 points, and the ramp reaches @", async () => {
    await run(["bun", join(DIR, "..", "v0-prototype", "render.ts"), "ring", "64", "36"], "v0 ring");
    const html = readFileSync(join(DIR, "..", "v0-prototype", "out", "ring.html"), "utf8");
    const greys = [...html.matchAll(/hsl\(0 0% (\d+)%\)/g)].map((m) => Number(m[1]));
    const v0 = greys.reduce((s, g) => s + g, 0) / greys.length;
    const cells = await skillGlyphs("torus");
    const mine = cells.reduce((s, c) => s + 28 + 64 * c.level, 0) / cells.length;
    expect(mine).toBeGreaterThan(v0 - 3);
    expect(cells.some((c) => c.ch === "@")).toBe(true);
  }, 60_000);
  test("subjects fill the frame like the lab's: the torus covers at least 90% as many cells", async () => {
    const lab = await renderWith((sc) => directed(toneOnly("spaced"), sc.id))(sceneById("torus"));
    const labCells = lab.cells.filter((c) => c.ch.trim() !== "").length;
    expect((await skillGlyphs("torus")).length).toBeGreaterThan(labCells * 0.9);
  }, 60_000);
  test("flat faces keep the lab's capped ramp: the cube shows no % or @", async () => {
    expect((await skillGlyphs("cube")).some((c) => c.ch === "%" || c.ch === "@")).toBe(false);
  }, 60_000);
});
