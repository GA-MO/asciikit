import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromeEval } from "../core/chrome.ts";
import { LOOKS, MONO, type Look } from "../core/frame.ts";

export const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("");
export const GX = 16, GY = 20;

export type GlyphTable = { look: Look; chars: string; grids: Float32Array[] };

const OUT = join(import.meta.dir, "out");

function parseGrids(raw: unknown, count: number): Float32Array[] {
  if (!Array.isArray(raw) || raw.length !== count) throw new Error(`glyph table has ${Array.isArray(raw) ? raw.length : "no"} entries, expected ${count}`);
  return raw.map((g, i) => {
    if (!Array.isArray(g) || g.length !== GX * GY || !g.every((v) => typeof v === "number")) throw new Error(`glyph ${i} grid is malformed`);
    return Float32Array.from(g);
  });
}

function glyphScript(look: Look, chars: string): string {
  const l = LOOKS[look];
  return `
      const S = 160, W = Math.round(${l.advance + l.spacing} * S), H = Math.round(${l.line} * S), GX = ${GX}, GY = ${GY};
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.font = S + 'px ' + ${JSON.stringify(MONO)}; g.textBaseline = 'alphabetic';
      const m = g.measureText('M');
      const base = (${l.line} * S - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
      return [...${JSON.stringify(chars)}].map(ch => {
        g.clearRect(0, 0, W, H); g.fillStyle = '#fff'; g.fillText(ch, 0, base);
        const d = g.getImageData(0, 0, W, H).data, out = new Array(GX * GY).fill(0), n = new Array(GX * GY).fill(0);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = Math.min(GY - 1, Math.floor(y * GY / H)) * GX + Math.min(GX - 1, Math.floor(x * GX / W)); out[k] += d[(y * W + x) * 4 + 3] / 255; n[k]++; }
        return out.map((v, i) => +(v / n[i]).toFixed(4));
      });`;
}

export async function glyphTable(look: Look, chars = ASCII): Promise<GlyphTable> {
  mkdirSync(OUT, { recursive: true });
  const file = join(OUT, `glyphs-${look}-${Bun.hash(glyphScript(look, chars)).toString(36)}.json`);
  if (!existsSync(file)) {
    await Bun.write(file, await chromeEval(`glyphs-${look}`, glyphScript(look, chars)));
  }
  const raw: unknown = JSON.parse(await Bun.file(file).text());
  return { look, chars, grids: parseGrids(raw, [...chars].length) };
}
