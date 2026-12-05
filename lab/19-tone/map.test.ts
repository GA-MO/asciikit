import { describe, expect, test } from "bun:test";
import { toText, type Art } from "../core/art.ts";
import { hybrid } from "../13-hillclimb/mapper.ts";
import { fieldOf } from "../13-hillclimb/render.ts";
import { SCENES, sceneById } from "../scenes.ts";
import { LOOK, cellsOf, lightParams, litField, mapCells, onEdge, renderTone } from "./map.ts";
import { DEFAULT_TONE, type Tone } from "./spec.ts";

const LIT = SCENES.filter((s) => s.kind !== "photo");
const ink = (art: Art) => art.cells.reduce((s, c) => s + LOOK.ramp.indexOf(c.ch === " " ? " " : c.ch), 0);

describe("dark mode at default settings", () => {
  for (const scene of LIT)
    test(`${scene.id} matches the 13 tone mapper cell for cell`, async () => {
      const p = lightParams(DEFAULT_TONE, 64, scene.id);
      const ref = (await hybrid(p))(await fieldOf(scene, p));
      const mine = await renderTone(scene, "dark");
      expect(toText(mine)).toBe(toText(ref));
      expect(mine.cells.map((c) => c.fg)).toEqual(ref.cells.map((c) => c.fg));
    });
});

describe("light mode", () => {
  test("a lit cell gets a sparser glyph than a shadowed one, the reverse of dark", async () => {
    const cells = cellsOf(await litField(sceneById("sphere"), DEFAULT_TONE, 64));
    const dark = mapCells(cells, "dark"), light = mapCells(cells, "light");
    let bright = 0, dim = 0;
    cells.lum.forEach((l, i) => {
      if (cells.cover[i]! < 1) return;
      if (l > cells.lum[bright]! || cells.cover[bright]! < 1) bright = i;
      if (l < cells.lum[dim]! || cells.cover[dim]! < 1) dim = i;
    });
    const slot = (a: Art, i: number) => LOOK.ramp.indexOf(a.cells[i]!.ch);
    expect(slot(dark, bright)).toBeGreaterThan(slot(dark, dim));
    expect(slot(light, bright)).toBeLessThan(slot(light, dim));
  });

  for (const scene of LIT)
    test(`${scene.id}: no silhouette cell is lighter than the contour glyph`, async () => {
      const cells = cellsOf(await litField(scene, { ...DEFAULT_TONE, exposure: 3, key: 4 }, 64));
      const art = mapCells(cells, "light", { ...DEFAULT_TONE, exposure: 3, key: 4 });
      const edges = art.cells.flatMap((c, i) => (cells.cover[i]! > 0 && onEdge(cells, i % cells.cols, Math.floor(i / cells.cols)) ? [c] : []));
      expect(edges.length).toBeGreaterThan(20);
      expect(edges.filter((c) => LOOK.ramp.indexOf(c.ch) < 3)).toEqual([]);
    });

  test("light mode keeps the same footprint as dark", async () => {
    const cells = cellsOf(await litField(sceneById("torus"), DEFAULT_TONE, 64));
    const inked = (a: Art) => a.cells.map((c) => c.ch !== " ");
    expect(inked(mapCells(cells, "light"))).toEqual(inked(mapCells(cells, "dark")));
  });
});

describe("light controls move the picture the right way", () => {
  const cases: [string, Tone, Tone][] = [
    ["exposure", { ...DEFAULT_TONE, exposure: -1 }, { ...DEFAULT_TONE, exposure: 1 }],
    ["key", { ...DEFAULT_TONE, key: 0.5 }, { ...DEFAULT_TONE, key: 2 }],
    ["ambient", { ...DEFAULT_TONE, ambient: 0 }, { ...DEFAULT_TONE, ambient: 0.4 }],
    ["gamma", { ...DEFAULT_TONE, gamma: 0.6 }, { ...DEFAULT_TONE, gamma: 1.8 }],
  ];
  for (const [name, low, high] of cases)
    test(`more ${name} means more ink on dark and less on light`, async () => {
      const scene = sceneById("heart");
      expect(ink(await renderTone(scene, "dark", high))).toBeGreaterThan(ink(await renderTone(scene, "dark", low)));
      expect(ink(await renderTone(scene, "light", high))).toBeLessThan(ink(await renderTone(scene, "light", low)));
    }, 30_000);

  test("contrast spreads the tones", async () => {
    const spread = (a: Art) => {
      const slots = a.cells.filter((c) => c.ch !== " ").map((c) => LOOK.ramp.indexOf(c.ch));
      const mean = slots.reduce((s, x) => s + x, 0) / slots.length;
      return slots.reduce((s, x) => s + (x - mean) ** 2, 0) / slots.length;
    };
    const scene = sceneById("sphere");
    expect(spread(await renderTone(scene, "dark", { ...DEFAULT_TONE, contrast: 2.5 }))).toBeGreaterThan(spread(await renderTone(scene, "dark", { ...DEFAULT_TONE, contrast: 0.5 })));
  });

  test("with no light at all the dark picture is the floor glyph only", async () => {
    const art = await renderTone(sceneById("cube"), "dark", { ...DEFAULT_TONE, key: 0, ambient: 0 });
    expect(new Set(art.cells.map((c) => c.ch))).toEqual(new Set([" ", "."]));
  });
});
