import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { correct, readPanels } from "./panel.ts";

const panels = readPanels();
const pictures = panels.flatMap((p) => p.pictures.map((g) => ({ ...g, panel: p.name })));
const RIVALS = new Set(["naming/fist-rig.ts"]);

describe("blind naming panels on record", () => {
  test("every picture has ten answers and a scene file", () => {
    for (const g of pictures) {
      expect(g.answers.length).toBe(10);
      expect(existsSync(join(import.meta.dir, g.scene))).toBe(true);
    }
  });
  test("every picture but the rival is named by at least 8 of 10 judges", () => {
    const low = pictures.filter((g) => !RIVALS.has(g.scene) && correct(g) < 8).map((g) => `${g.panel}: ${g.scene} ${correct(g)}/10`);
    expect(low).toEqual([]);
  });
  test("the fist from the mesh is named more often than the fist from the rig", () => {
    const of = (s: string) => pictures.find((g) => g.scene === s);
    const mesh = of("naming/fist-mesh.ts"), rig = of("naming/fist-rig.ts");
    expect(mesh && rig && correct(mesh) > correct(rig)).toBe(true);
  });
});
