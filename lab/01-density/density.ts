import { BLANK, makeArt, type Art } from "../core/art.ts";
import type { Field } from "../core/field.ts";

export const RAMP_V0 = " .:-=+*#%@";
export const RAMP_LONG = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";

export const toneOf = (meanLum: number, coverFrac: number) => Math.pow(meanLum, 0.8) * (0.4 + 0.6 * coverFrac);

export function cellTone(f: Field, c: number, r: number): { tone: number; cover: number } {
  let lum = 0, cover = 0;
  for (let y = r * f.sy; y < (r + 1) * f.sy; y++)
    for (let x = c * f.sx; x < (c + 1) * f.sx; x++) {
      lum += f.lum[y * f.w + x]!;
      cover += f.cover[y * f.w + x]!;
    }
  if (cover === 0) return { tone: 0, cover: 0 };
  const n = f.sx * f.sy;
  return { tone: toneOf(lum / cover, cover / n), cover: cover / n };
}

export function densityArt(f: Field, ramp: string): Art {
  return makeArt("spaced", f.cols, f.rows, (c, r) => {
    const { tone, cover } = cellTone(f, c, r);
    if (cover === 0) return BLANK;
    const i = Math.max(1, Math.min(ramp.length - 1, Math.round(tone * (ramp.length - 1))));
    return { ch: ramp[i]!, fg: tone, bg: 0 };
  });
}
