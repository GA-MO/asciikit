import type { Grid } from "./frame.ts";

export type Field = Grid & {
  w: number;
  h: number;
  lum: Float32Array;
  cover: Float32Array;
  depth: Float32Array;
  normal: Float32Array;
  id: Uint8Array;
};

export function emptyField(grid: Grid): Field {
  const w = grid.cols * grid.sx, h = grid.rows * grid.sy, n = w * h;
  return { ...grid, w, h, lum: new Float32Array(n), cover: new Float32Array(n), depth: new Float32Array(n).fill(Infinity), normal: new Float32Array(n * 3), id: new Uint8Array(n) };
}

export const screenU = (f: { w: number; h: number }, x: number) => ((x + 0.5) / f.w * 2 - 1) * (f.w / f.h);
export const screenV = (f: { h: number }, y: number) => -((y + 0.5) / f.h * 2 - 1);

export function cellMean(f: Field, c: number, r: number, x0 = 0, y0 = 0, x1 = f.sx, y1 = f.sy): { lum: number; cover: number } {
  let lum = 0, cover = 0, n = 0;
  for (let y = r * f.sy + y0; y < r * f.sy + y1; y++)
    for (let x = c * f.sx + x0; x < c * f.sx + x1; x++) {
      const i = y * f.w + x;
      lum += f.lum[i]!;
      cover += f.cover[i]!;
      n++;
    }
  return { lum: lum / n, cover: cover / n };
}
