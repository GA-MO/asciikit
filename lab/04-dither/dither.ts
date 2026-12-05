import { BLANK, makeArt, type Art } from "../core/art.ts";
import type { Field } from "../core/field.ts";
import { cellTone } from "../01-density/density.ts";

export const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);

export function ditherArt(f: Field, ramp: string, mode: "floyd" | "bayer"): Art {
  const L = ramp.length - 1;
  const tones = new Float32Array(f.cols * f.rows), covers = new Float32Array(f.cols * f.rows);
  for (let r = 0; r < f.rows; r++)
    for (let c = 0; c < f.cols; c++) {
      const t = cellTone(f, c, r);
      tones[r * f.cols + c] = t.tone * L;
      covers[r * f.cols + c] = t.cover;
    }
  const level = new Int32Array(f.cols * f.rows);
  const err = Float32Array.from(tones);
  for (let r = 0; r < f.rows; r++)
    for (let c = 0; c < f.cols; c++) {
      const i = r * f.cols + c;
      if (covers[i] === 0) continue;
      if (mode === "bayer") {
        level[i] = Math.max(1, Math.min(L, Math.round(tones[i]! + BAYER4[(r % 4) * 4 + (c % 4)]!)));
        continue;
      }
      const v = err[i]!, q = Math.max(1, Math.min(L, Math.round(v))), e = v - q;
      level[i] = q;
      const spread = (dc: number, dr: number, w: number) => {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || cc >= f.cols || rr >= f.rows || covers[rr * f.cols + cc] === 0) return;
        err[rr * f.cols + cc]! += e * w;
      };
      spread(1, 0, 7 / 16);
      spread(-1, 1, 3 / 16);
      spread(0, 1, 5 / 16);
      spread(1, 1, 1 / 16);
    }
  return makeArt("spaced", f.cols, f.rows, (c, r) => {
    const i = r * f.cols + c;
    if (covers[i] === 0) return BLANK;
    return { ch: ramp[level[i]!]!, fg: tones[i]! / L, bg: 0 };
  });
}
