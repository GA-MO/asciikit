import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LEVELS, toText } from "../core/art.ts";
import { method } from "../13-hillclimb/method.ts";
import { sceneById } from "../scenes.ts";
import { blocksText, type Blocks, type Half } from "./blocks.ts";
import { parseOptions } from "./options.ts";
import { photoNotes, renderPicture, writeOutputs } from "./render.ts";
import { DEFAULT_TONE, type Tone } from "./spec.ts";

const photo = sceneById("photo");
const level = (b: number) => Math.round(b * (LEVELS - 1));
const blocksAt = async (tone: Tone = DEFAULT_TONE): Promise<Blocks> => {
  const p = await renderPicture({ scene: "photo", tone, cols: 64 });
  if (p.kind !== "blocks") throw new Error("the photo must render as half blocks");
  return p.blocks;
};
const mean = (hs: Half[]) => {
  const on = hs.filter((h): h is number => h !== null);
  return on.reduce((s, x) => s + x, 0) / on.length;
};

describe("the photo in half blocks", () => {
  test("dark at default settings is 13's photo mode cell for cell: glyph, top grey and bottom grey", async () => {
    const tone = method.variants.find((v) => v.id === "tone");
    if (!tone) throw new Error("13 has no tone variant");
    const ref = await tone.render(photo), b = await blocksAt();
    expect([b.cols, b.rows]).toEqual([ref.cols, ref.rows]);
    expect(blocksText(b)).toBe(toText(ref));
    ref.cells.forEach((c, i) => {
      const top = b.top[i] ?? null, bottom = b.bottom[i] ?? null;
      if (c.ch === "▀") {
        expect(top).not.toBeNull();
        expect(level(top ?? -1)).toBe(level(c.fg));
        if (bottom !== null) expect(level(bottom)).toBe(level(c.bg));
        else expect(c.bg).toBe(0);
      } else if (c.ch === "▄") {
        expect(top).toBeNull();
        expect(level(bottom ?? -1)).toBe(level(c.fg));
      } else expect(top === null && bottom === null).toBe(true);
    });
  }, 30_000);

  test("brightness, contrast and midtones move the photo's greys, which light mode keeps uninverted", async () => {
    const base = await blocksAt();
    expect(mean((await blocksAt({ ...DEFAULT_TONE, exposure: 1 })).top)).toBeGreaterThan(mean(base.top));
    expect(mean((await blocksAt({ ...DEFAULT_TONE, gamma: 2 })).top)).toBeGreaterThan(mean(base.top));
    const flat = await blocksAt({ ...DEFAULT_TONE, contrast: 0.5 }), steep = await blocksAt({ ...DEFAULT_TONE, contrast: 2 });
    const spread = (b: Blocks) => {
      const on = b.top.filter((h): h is number => h !== null), m = mean(b.top);
      return on.reduce((s, x) => s + (x - m) ** 2, 0) / on.length;
    };
    expect(spread(steep)).toBeGreaterThan(spread(flat));
    expect((await blocksAt({ ...DEFAULT_TONE, exposure: -3 })).top.map((h) => h === null)).toEqual(base.top.map((h) => h === null));
  }, 30_000);

  test("every output carries half blocks, and auto carries one picture with both palettes", async () => {
    const dir = mkdtempSync(join(tmpdir(), "asciikit-19-"));
    try {
      const files = await writeOutputs(parseOptions(["photo", "--bg", "auto"]), dir);
      expect(files.map((f) => f.slice(dir.length + 1))).toEqual(["photo-auto.txt", "photo-auto.html", "photo-auto.svg"]);
      const [txt, html, svg] = files.map((f) => readFileSync(f, "utf8"));
      expect(txt).toContain("▀");
      expect(txt).not.toMatch(/[.:\-=+*#]/);
      expect(html!.split("<pre ").length - 1).toBe(1);
      expect(html).toContain("blk");
      expect(html).toContain("@media (prefers-color-scheme:dark)");
      expect(svg).toContain("<rect class=\"v");
      expect(svg).not.toContain("<text");
      expect(svg).toContain("@media (prefers-color-scheme:dark)");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);

  test("the CLI names the flags a photo ignores, and only those", () => {
    expect(photoNotes(parseOptions(["photo"]))).toEqual([]);
    expect(photoNotes(parseOptions(["photo", "--exposure", "1", "--bg", "light"]))).toEqual([]);
    expect(photoNotes(parseOptions(["torus", "--key", "2"]))).toEqual([]);
    const [one] = photoNotes(parseOptions(["photo", "--key", "2"]));
    expect(one).toMatch(/--key does not change it/);
    const [two] = photoNotes(parseOptions(["photo", "--key", "2", "--ambient", "0.3"]));
    expect(two).toMatch(/--ambient and --key do not change it/);
  });
});
