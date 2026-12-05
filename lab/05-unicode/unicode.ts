import { BLANK, makeArt, type Art, type Cell } from "../core/art.ts";
import { cellMean, type Field } from "../core/field.ts";
import { BAYER4 } from "../04-dither/dither.ts";
import { toneOf } from "../01-density/density.ts";

const lift = (lum: number, cover: number) => (cover === 0 ? 0 : toneOf(lum / cover, cover));

export function blockArt(f: Field): Art {
  const ramp = " ░▒▓█";
  return makeArt("tight", f.cols, f.rows, (c, r) => {
    const { lum, cover } = cellMean(f, c, r);
    if (cover === 0) return BLANK;
    const t = lift(lum, cover);
    return { ch: ramp[Math.max(1, Math.min(4, Math.round(t * 4)))]!, fg: t, bg: 0 };
  });
}

export function halfBlockArt(f: Field): Art {
  const half = f.sy / 2;
  return makeArt("tight", f.cols, f.rows, (c, r): Cell => {
    const top = cellMean(f, c, r, 0, 0, f.sx, half), bot = cellMean(f, c, r, 0, half, f.sx, f.sy);
    const tt = lift(top.lum, top.cover), tb = lift(bot.lum, bot.cover);
    const onT = top.cover > 0.3, onB = bot.cover > 0.3;
    if (onT && onB) return { ch: "▀", fg: tt, bg: tb };
    if (onT) return { ch: "▀", fg: tt, bg: 0 };
    if (onB) return { ch: "▄", fg: tb, bg: 0 };
    return BLANK;
  });
}

const DOTS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
];

export function brailleArt(f: Field): Art {
  const dw = f.sx / 2, dh = f.sy / 4;
  return makeArt("braille", f.cols, f.rows, (c, r) => {
    let bits = 0;
    const all = cellMean(f, c, r);
    for (let dy = 0; dy < 4; dy++)
      for (let dx = 0; dx < 2; dx++) {
        const m = cellMean(f, c, r, dx * dw, dy * dh, (dx + 1) * dw, (dy + 1) * dh);
        if (m.cover === 0) continue;
        const t = lift(m.lum, m.cover) * 1.6;
        const threshold = BAYER4[((r * 4 + dy) % 4) * 4 + ((c * 2 + dx) % 4)]! + 0.5;
        if (t > threshold * 0.9 + 0.05) bits |= DOTS[dy]![dx]!;
      }
    if (bits === 0) return { ch: "⠀", fg: 0, bg: 0 };
    return { ch: String.fromCharCode(0x2800 + bits), fg: lift(all.lum, all.cover), bg: 0 };
  });
}
