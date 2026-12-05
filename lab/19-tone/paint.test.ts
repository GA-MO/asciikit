import { describe, expect, test } from "bun:test";
import { BLANK, makeArt, type Art } from "../core/art.ts";
import type { Blocks } from "./blocks.ts";
import { pictureHtml, pictureSvg, photoHex, type Picture } from "./paint.ts";

const disc = (ch: string, cols = 12, rows = 6): Art =>
  makeArt("spaced", cols, rows, (c, r) => (Math.hypot((c - cols / 2) / (cols / 2), (r - rows / 2) / (rows / 2)) < 0.8 ? { ch, fg: 0.6, bg: 0 } : BLANK));

const glyphs = (dark: Art, light: Art): Picture => ({ kind: "glyphs", dark, light });
const count = (s: string, part: string) => s.split(part).length - 1;

describe("auto by prefers-color-scheme", () => {
  const both = glyphs(disc("#"), disc(":"));

  test("HTML carries both glyph sets and switches by media query", () => {
    const html = pictureHtml(both, ["dark", "light"]);
    expect(count(html, "<pre ")).toBe(2);
    expect(html).toContain("m-dark");
    expect(html).toContain("m-light");
    expect(html).toContain("#");
    expect(html).toContain(":");
    expect(html).toContain("@media (prefers-color-scheme:dark)");
    expect(html).toContain("color-scheme:light dark");
  });

  test("SVG carries both glyph sets and switches by media query", () => {
    const svg = pictureSvg(both, ["dark", "light"]);
    expect(count(svg, "<g class=")).toBe(2);
    expect(svg).toContain("@media (prefers-color-scheme:dark)");
    expect(svg).toMatch(/\.g-dark\{display:none\}/);
  });

  test("one mode has no switch and only its own glyphs", () => {
    for (const out of [pictureHtml(both, ["light"]), pictureSvg(both, ["dark"])]) expect(out).not.toContain("prefers-color-scheme");
    expect(count(pictureHtml(both, ["light"]), "<pre ")).toBe(1);
    expect(pictureHtml(both, ["light"])).not.toContain("m-dark\"");
  });

  test("light paints on cream, dark on the gallery field", () => {
    expect(pictureSvg(both, ["light"])).toContain(".field{fill:#f4f1ea}");
    expect(pictureSvg(both, ["dark"])).toContain(".field{fill:#1c1c1c}");
  });

  test("the two arts must be the same size", () => expect(() => pictureHtml(glyphs(disc("#", 12), disc(":", 14)), ["dark"])).toThrow(/both must match/));
});

describe("half blocks", () => {
  const blocks: Blocks = { cols: 4, rows: 1, top: [1, 0, null, null], bottom: [0, null, 0.5, null] };
  const photo: Picture = { kind: "blocks", blocks };
  const hexOf = (svg: string, cls: string) => svg.match(new RegExp(`\\.${cls}\\{fill:(#[0-9a-f]{6})\\}`))?.[1];

  test("a black half under the cut-out is painted, not left as the field", () => {
    const html = pictureHtml(photo, ["light"]);
    expect(html).toContain('<i class="t15 u0">▀</i>');
    expect(html).toContain('<i class="t0">▀</i>');
    expect(html).toContain('<i class="t8">▄</i>');
    expect(html).toContain(`.blk .u0{background:${photoHex("light", 0)}}`);
  });

  test("outside the cut-out stays empty on both backgrounds", () => {
    const svg = pictureSvg(photo, ["light"]);
    expect(count(svg, '<rect class="v')).toBe(4);
    expect(count(pictureHtml(photo, ["dark"]), "▀") + count(pictureHtml(photo, ["dark"]), "▄")).toBe(3);
  });

  test("light keeps the photo's own greys: bright stays light and lighter than dark ink, not inverted", () => {
    const svg = pictureSvg(photo, ["light"]);
    const grey = (cls: string) => parseInt(hexOf(svg, cls)!.slice(1, 3), 16);
    expect(grey("v15")).toBeGreaterThan(grey("v8"));
    expect(grey("v8")).toBeGreaterThan(grey("v0"));
    expect(grey("v15")).toBeLessThan(0xf1);
  });

  test("auto carries one block picture with both palettes switched by media query", () => {
    const html = pictureHtml(photo, ["dark", "light"]), svg = pictureSvg(photo, ["dark", "light"]);
    expect(count(html, "<pre ")).toBe(1);
    expect(html).toContain("@media (prefers-color-scheme:dark)");
    expect(html).toContain(`.blk .t15{color:${photoHex("dark", 15)}}`);
    expect(html).toContain(`.blk .t15{color:${photoHex("light", 15)}}`);
    expect(svg).toContain("@media (prefers-color-scheme:dark)");
    expect(svg).toContain(".field{fill:#f4f1ea}");
    expect(svg).toContain(".field{fill:#1c1c1c}");
  });

  test("one mode carries one palette", () => {
    const html = pictureHtml(photo, ["dark"]);
    expect(html).not.toContain("prefers-color-scheme");
    expect(count(html, ".blk .t15{")).toBe(1);
    expect(html).toContain(`.blk .t15{color:${photoHex("dark", 15)}}`);
  });
});
