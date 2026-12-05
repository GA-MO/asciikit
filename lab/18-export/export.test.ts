import { describe, expect, test } from "bun:test";
import { RAMP_V0 } from "../01-density/density.ts";
import { EDGE_SET } from "../02-shape/method.ts";
import { BLANK, makeArt, toText, type Art, type Cell } from "../core/art.ts";
import { GLYPHS } from "./font.ts";
import { gifFrameCount } from "./gif.ts";
import { checkArt, mp4ViaFfmpeg, PALETTE, pixelSize, rasterize, toAnsi, toGif, toHtml, toPlainText, toPng, toSvg } from "./export.ts";

const ring = (cols = 12, rows = 6, ch = "@"): Art =>
  makeArt("spaced", cols, rows, (c, r) => {
    const d = Math.hypot((c - cols / 2) / (cols / 2), (r - rows / 2) / (rows / 2));
    return d < 0.9 ? { ch: d < 0.5 ? ch : ".", fg: 1 - d, bg: 0 } : BLANK;
  });
const withCell = (art: Art, i: number, cell: Cell): Art => ({ ...art, cells: art.cells.map((c, j) => (j === i ? cell : c)) });

function lzwDecode(data: Uint8Array, minCode: number, count: number): Uint8Array {
  const clear = 1 << minCode, eoi = clear + 1, out = new Uint8Array(count);
  let dict: number[][] = [], size = minCode + 1, pos = 0, bit = 0, prev: number[] | null = null;
  const reset = () => {
    dict = Array.from({ length: eoi + 1 }, (_, i) => [i]);
    size = minCode + 1;
    prev = null;
  };
  reset();
  while (true) {
    let code = 0;
    for (let b = 0; b < size; b++, bit++) code |= ((data[bit >> 3]! >> (bit & 7)) & 1) << b;
    if (code === clear) {
      reset();
      continue;
    }
    if (code === eoi) break;
    const entry: number[] = dict[code] ?? (prev ? [...prev, prev[0]!] : []);
    if (entry.length === 0) throw new Error(`bad code ${code}`);
    out.set(entry, pos);
    pos += entry.length;
    if (prev && dict.length < 4096) dict.push([...prev, entry[0]!]);
    if (dict.length === 1 << size && size < 12) size++;
    prev = entry;
  }
  if (pos !== count) throw new Error(`decoded ${pos} pixels, expected ${count}`);
  return out;
}

function firstFrame(gif: Uint8Array): { w: number; h: number; pixels: Uint8Array } {
  const w = gif[6]! | (gif[7]! << 8), h = gif[8]! | (gif[9]! << 8);
  let o = 13 + 3 * (1 << ((gif[10]! & 7) + 1));
  while (gif[o] === 0x21) {
    o += 2;
    while (gif[o] !== 0) o += gif[o]! + 1;
    o++;
  }
  if (gif[o] !== 0x2c) throw new Error(`no image descriptor at byte ${o}`);
  const minCode = gif[o + 10]!;
  const chunks: number[] = [];
  for (let p = o + 11; gif[p] !== 0; p += gif[p]! + 1) chunks.push(...gif.subarray(p + 1, p + 1 + gif[p]!));
  return { w, h, pixels: lzwDecode(new Uint8Array(chunks), minCode, w * h) };
}

describe("checkArt rejects art that cannot be exported", () => {
  test("zero columns", () => expect(() => checkArt({ ...ring(), cols: 0, cells: [] })).toThrow(/art is empty: it has 0 columns/));
  test("zero rows", () => expect(() => checkArt({ ...ring(), rows: 0, cells: [] })).toThrow(/art is empty/));
  test("fractional and negative sizes", () => {
    expect(() => checkArt({ ...ring(), cols: 1.5 })).toThrow(/whole numbers/);
    expect(() => checkArt({ ...ring(), rows: -6 })).toThrow(/whole numbers/);
  });
  test("cells that do not match the size", () => expect(() => checkArt({ ...ring(), cells: ring().cells.slice(1) })).toThrow(/has 71 cells, but 12 columns × 6 rows needs 72/));
  test("every cell a space", () => expect(() => checkArt(makeArt("spaced", 8, 4, () => BLANK))).toThrow(/is blank/));
  test("two characters in one cell", () => expect(() => checkArt(withCell(ring(), 0, { ch: "ab", fg: 1, bg: 0 }))).toThrow(/cell 0,0 must hold exactly one character, got "ab"/));
  test("an empty character", () => expect(() => checkArt(withCell(ring(), 3, { ch: "", fg: 1, bg: 0 }))).toThrow(/cell 3,0 must hold exactly one character/));
  test("a control character", () => expect(() => checkArt(withCell(ring(), 0, { ch: "\x1b", fg: 1, bg: 0 }))).toThrow(/control character \(U\+001b\)/));
  test("a brightness that is not a number", () => expect(() => checkArt(withCell(ring(), 13, { ch: "@", fg: Number.NaN, bg: 0 }))).toThrow(/cell 1,1 has a brightness that is not a number/));
  test("every export runs the check", () => {
    const empty = { ...ring(), cols: 0, cells: [] };
    for (const f of [toPlainText, toAnsi, toHtml, toSvg, toPng]) expect(() => f(empty)).toThrow(/art is empty/);
  });
});

describe("text", () => {
  test("plain text is the art's text with a final newline", () => expect(toPlainText(ring())).toBe(`${toText(ring())}\n`));
  test("ANSI text is the same text once its colour codes are removed", () => expect(toAnsi(ring()).replace(/\x1b\[[0-9;]*m/g, "")).toBe(toPlainText(ring())));
  test("ANSI uses only the 24 greys of the 256-colour palette", () => {
    const codes = [...toAnsi(ring()).matchAll(/\x1b\[38;5;(\d+)m/g)].map((m) => Number(m[1]));
    expect(codes.length).toBeGreaterThan(1);
    for (const c of codes) expect(c >= 232 && c <= 255).toBe(true);
  });
  test("ANSI resets the colour at the end of every coloured line", () => {
    for (const line of toAnsi(ring()).trimEnd().split("\n")) if (line.includes("\x1b[38")) expect(line.endsWith("\x1b[0m")).toBe(true);
  });
});

describe("HTML and SVG", () => {
  test("HTML is one file that escapes the title", () => {
    const html = toHtml(ring(), "<torus> & co");
    expect(html).toContain("<title>&lt;torus&gt; &amp; co</title>");
    expect(html).not.toMatch(/<(link|script)\b/);
    expect(html).toContain("container-type:inline-size");
  });
  test("SVG text gives back every row, spaces kept, so it can be copied", () => {
    const art = withCell(ring(), 30, { ch: "<", fg: 0.5, bg: 0 });
    const text = [...toSvg(art).matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
    expect(text).toEqual(Array.from({ length: art.rows }, (_, r) => art.cells.slice(r * art.cols, (r + 1) * art.cols).map((c) => c.ch).join("")));
  });
  test("SVG carries one fill per grey level it uses and scales from its viewBox", () => {
    const svg = toSvg(ring());
    expect(svg).toMatch(/viewBox="0 0 [\d.]+ [\d.]+"/);
    expect(svg).toMatch(/\.f15\{fill:#ebebeb\}/);
    expect(svg).toContain("white-space:pre");
  });
});

describe("bitmap font and PNG", () => {
  test("has a glyph for every character of the ramp and the edge set", () => {
    for (const ch of RAMP_V0 + EDGE_SET) expect(GLYPHS.has(ch)).toBe(true);
  });
  test("every glyph but the space has ink", () => {
    for (const [ch, bits] of GLYPHS) expect(bits.some((b) => b === 1)).toBe(ch !== " ");
  });
  test("rejects characters it has no glyph for, and names them", () => expect(() => rasterize(withCell(withCell(ring(), 0, { ch: "Q", fg: 1, bg: 0 }), 1, { ch: "é", fg: 1, bg: 0 }))).toThrow(/no glyph for "Q" \(U\+0051\), "é" \(U\+00E9\)/));
  for (const bad of [0, -1, 1.5, 17, Number.NaN]) test(`rejects scale ${bad}`, () => expect(() => toPng(ring(), bad)).toThrow(/scale must be a whole number from 1 to 16/));
  test("rejects an image too big to make", () => expect(() => rasterize(ring(400, 200), 16)).toThrow(/would be 51200×32000 pixels/));
  test("a cell is 8×10 pixels per scale step and ink takes the cell's grey", () => {
    const art = makeArt("spaced", 8, 4, (c, r) => (c === 2 && r === 1 ? { ch: "|", fg: 1, bg: 0 } : BLANK));
    const bmp = rasterize(art, 2);
    expect([bmp.w, bmp.h]).toEqual([128, 80]);
    expect(new Set(bmp.index)).toEqual(new Set([0, 16]));
    expect(bmp.index[(10 * 2 + 4) * bmp.w + 2 * 8 * 2 + 3 * 2]).toBe(16);
  });
  test("PNG starts with the PNG signature", () => expect([...toPng(ring()).subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]));
  test("palette is the field colour then 16 greys, darkest first", () => {
    expect(PALETTE.length).toBe(17);
    expect(PALETTE[0]).toBe(0x1c);
    for (let i = 2; i < PALETTE.length; i++) expect(PALETTE[i]!).toBeGreaterThan(PALETTE[i - 1]!);
  });
});

describe("GIF", () => {
  const frames = [ring(), ring(12, 6, "#"), ring(12, 6, "%")];
  test("has one image per frame and the frame size", () => expect(gifFrameCount(toGif(frames, 12, 1))).toEqual({ frames: 3, w: 96, h: 60 }));
  test("first frame decodes back to the rasterised pixels", () => {
    const f = firstFrame(toGif(frames, 12, 1));
    expect(f.pixels).toEqual(rasterize(frames[0]!, 1).index);
  });
  test("a frame big enough to fill the LZW table still decodes", () => {
    const noisy = makeArt("spaced", 64, 36, (c, r) => ({ ch: "@#%*+=-:."[(c * 7 + r * 13) % 9]!, fg: ((c * 31 + r * 17) % 16) / 15, bg: 0 }));
    const f = firstFrame(toGif([noisy], 12, 2));
    expect(f.pixels).toEqual(rasterize(noisy, 2).index);
  });
  test("rejects no frames", () => expect(() => toGif([])).toThrow(/at least one frame, got none/));
  test("rejects frames of different sizes", () => expect(() => toGif([ring(), ring(16, 8)])).toThrow(/frame 1 is 16×8 spaced, but frame 0 is 12×6 spaced/));
  for (const bad of [0, -12, 51, Number.NaN, Number.POSITIVE_INFINITY]) test(`rejects ${bad} fps`, () => expect(() => toGif([ring()], bad)).toThrow(/fps must be a number from 1 to 50/));
  test("rejects a bad frame and says which one", () => expect(() => toGif([ring(), withCell(ring(), 0, { ch: "@", fg: Number.POSITIVE_INFINITY, bg: 0 })])).toThrow(/frame 1 cell 0,0/));
  test("the frame counter rejects a file that is not a GIF", () => expect(() => gifFrameCount(toPng(ring()))).toThrow(/not a GIF/));
});

describe("video sizes and the optional ffmpeg", () => {
  test("pixel size keeps the art's shape and an even height", () => expect(pixelSize(ring(64, 36), 1024)).toEqual({ w: 1024, h: 718 }));
  for (const bad of [0, 63, 1024.5, 9000]) test(`rejects width ${bad}`, () => expect(() => pixelSize(ring(), bad)).toThrow(/width must be a whole number of pixels from 64 to 8192/));
  test("without ffmpeg the mp4 is skipped with a reason, not an error", async () => {
    const r = await mp4ViaFfmpeg([ring()], 12, 2, null);
    expect(r).toEqual({ made: false, reason: expect.stringMatching(/ffmpeg is not on PATH/) });
  });
});
