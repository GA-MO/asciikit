import { toneOf } from "../01-density/density.ts";
import { cellMean, type Field } from "../core/field.ts";
import { gridFor } from "../core/frame.ts";
import { photoField } from "../09-photo/photo.ts";
import { sCurve, type Tone } from "./spec.ts";

export type Half = number | null;
export type Blocks = { cols: number; rows: number; top: Half[]; bottom: Half[] };

export const BLOCK_LOOK = "tight";
const ON = 0.3;

export const shadeHalf = (t: number, tone: Tone) => sCurve(Math.min(1, Math.pow(t, 1 / tone.gamma) * Math.pow(2, tone.exposure)), tone.contrast);

export function blocksOf(f: Field, tone: Tone): Blocks {
  const top: Half[] = [], bottom: Half[] = [];
  const half = (m: { lum: number; cover: number }): Half => (m.cover > ON ? shadeHalf(toneOf(m.lum / m.cover, m.cover), tone) : null);
  for (let r = 0; r < f.rows; r++)
    for (let c = 0; c < f.cols; c++) {
      top.push(half(cellMean(f, c, r, 0, 0, f.sx, f.sy / 2)));
      bottom.push(half(cellMean(f, c, r, 0, f.sy / 2, f.sx, f.sy)));
    }
  return { cols: f.cols, rows: f.rows, top, bottom };
}

export const photoBlocks = async (source: string, tone: Tone, cols: number): Promise<Blocks> => blocksOf(await photoField(source, gridFor(BLOCK_LOOK, cols)), tone);

export function blocksText(b: Blocks): string {
  const lines: string[] = [];
  for (let r = 0; r < b.rows; r++) {
    let line = "";
    for (let c = 0; c < b.cols; c++) {
      const i = r * b.cols + c;
      line += b.top[i] !== null ? "▀" : b.bottom[i] !== null ? "▄" : " ";
    }
    lines.push(line.trimEnd());
  }
  return lines.join("\n");
}
