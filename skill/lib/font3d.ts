type Stroke = readonly [x1: number, y1: number, x2: number, y2: number] | readonly [cx: number, cy: number, r: number, from: number, to: number];
type Glyph = { width: number; strokes: readonly Stroke[] };

export const STROKE = 0.1;
const GAP = 0.14;

const O: Stroke[] = [[0.1, 0.35, 0.1, 0.65], [0.6, 0.35, 0.6, 0.65], [0.35, 0.65, 0.25, 0, 180], [0.35, 0.35, 0.25, 180, 360]];
const P: Stroke[] = [[0.1, 0.1, 0.1, 0.9], [0.1, 0.9, 0.35, 0.9], [0.35, 0.7, 0.2, -90, 90], [0.1, 0.5, 0.35, 0.5]];
const dot = (x: number, y: number): Stroke => [x, y, x, y];

const GLYPHS: Record<string, Glyph> = {
  A: { width: 0.8, strokes: [[0.1, 0.1, 0.4, 0.9], [0.4, 0.9, 0.7, 0.1], [0.24, 0.36, 0.56, 0.36]] },
  B: { width: 0.7, strokes: [[0.1, 0.1, 0.1, 0.9], [0.1, 0.9, 0.38, 0.9], [0.38, 0.7, 0.2, -90, 90], [0.1, 0.5, 0.4, 0.5], [0.4, 0.3, 0.2, -90, 90], [0.1, 0.1, 0.4, 0.1]] },
  C: { width: 0.7, strokes: [[0.35, 0.65, 0.25, 25, 180], [0.1, 0.35, 0.1, 0.65], [0.35, 0.35, 0.25, 180, 335]] },
  D: { width: 0.7, strokes: [[0.1, 0.1, 0.1, 0.9], [0.1, 0.9, 0.35, 0.9], [0.35, 0.65, 0.25, 0, 90], [0.6, 0.35, 0.6, 0.65], [0.35, 0.35, 0.25, 270, 360], [0.1, 0.1, 0.35, 0.1]] },
  E: { width: 0.6, strokes: [[0.1, 0.1, 0.1, 0.9], [0.1, 0.9, 0.5, 0.9], [0.1, 0.5, 0.45, 0.5], [0.1, 0.1, 0.5, 0.1]] },
  F: { width: 0.6, strokes: [[0.1, 0.1, 0.1, 0.9], [0.1, 0.9, 0.5, 0.9], [0.1, 0.5, 0.45, 0.5]] },
  G: { width: 0.7, strokes: [[0.35, 0.65, 0.25, 25, 180], [0.1, 0.35, 0.1, 0.65], [0.35, 0.35, 0.25, 180, 360], [0.6, 0.35, 0.6, 0.45], [0.4, 0.45, 0.6, 0.45]] },
  H: { width: 0.7, strokes: [[0.1, 0.1, 0.1, 0.9], [0.6, 0.1, 0.6, 0.9], [0.1, 0.5, 0.6, 0.5]] },
  I: { width: 0.2, strokes: [[0.1, 0.1, 0.1, 0.9]] },
  J: { width: 0.6, strokes: [[0.5, 0.9, 0.5, 0.33], [0.3, 0.33, 0.2, 180, 360]] },
  K: { width: 0.7, strokes: [[0.1, 0.1, 0.1, 0.9], [0.1, 0.4, 0.6, 0.9], [0.3, 0.58, 0.6, 0.1]] },
  L: { width: 0.55, strokes: [[0.1, 0.9, 0.1, 0.1], [0.1, 0.1, 0.45, 0.1]] },
  M: { width: 0.9, strokes: [[0.1, 0.1, 0.1, 0.9], [0.1, 0.9, 0.45, 0.4], [0.45, 0.4, 0.8, 0.9], [0.8, 0.9, 0.8, 0.1]] },
  N: { width: 0.7, strokes: [[0.1, 0.1, 0.1, 0.9], [0.1, 0.9, 0.6, 0.1], [0.6, 0.1, 0.6, 0.9]] },
  O: { width: 0.7, strokes: O },
  P: { width: 0.65, strokes: P },
  Q: { width: 0.75, strokes: [...O, [0.42, 0.3, 0.65, 0.05]] },
  R: { width: 0.65, strokes: [...P, [0.3, 0.5, 0.55, 0.1]] },
  S: { width: 0.65, strokes: [[0.325, 0.7, 0.2, 15, 270], [0.325, 0.3, 0.2, -165, 90]] },
  T: { width: 0.7, strokes: [[0.1, 0.9, 0.6, 0.9], [0.35, 0.9, 0.35, 0.1]] },
  U: { width: 0.7, strokes: [[0.1, 0.9, 0.1, 0.35], [0.35, 0.35, 0.25, 180, 360], [0.6, 0.35, 0.6, 0.9]] },
  V: { width: 0.75, strokes: [[0.1, 0.9, 0.375, 0.1], [0.375, 0.1, 0.65, 0.9]] },
  W: { width: 1, strokes: [[0.1, 0.9, 0.3, 0.1], [0.3, 0.1, 0.5, 0.6], [0.5, 0.6, 0.7, 0.1], [0.7, 0.1, 0.9, 0.9]] },
  X: { width: 0.7, strokes: [[0.1, 0.9, 0.6, 0.1], [0.1, 0.1, 0.6, 0.9]] },
  Y: { width: 0.7, strokes: [[0.1, 0.9, 0.35, 0.5], [0.6, 0.9, 0.35, 0.5], [0.35, 0.5, 0.35, 0.1]] },
  Z: { width: 0.65, strokes: [[0.1, 0.9, 0.55, 0.9], [0.55, 0.9, 0.1, 0.1], [0.1, 0.1, 0.55, 0.1]] },
  "0": { width: 0.7, strokes: O },
  "1": { width: 0.45, strokes: [[0.1, 0.72, 0.3, 0.9], [0.3, 0.9, 0.3, 0.1]] },
  "2": { width: 0.65, strokes: [[0.325, 0.675, 0.225, -35, 180], [0.51, 0.55, 0.1, 0.1], [0.1, 0.1, 0.55, 0.1]] },
  "3": { width: 0.6, strokes: [[0.3, 0.7, 0.2, -90, 155], [0.3, 0.3, 0.2, -155, 90]] },
  "4": { width: 0.7, strokes: [[0.45, 0.1, 0.45, 0.9], [0.45, 0.9, 0.1, 0.35], [0.1, 0.35, 0.6, 0.35]] },
  "5": { width: 0.65, strokes: [[0.55, 0.9, 0.15, 0.9], [0.15, 0.9, 0.15, 0.55], [0.15, 0.55, 0.33, 0.55], [0.33, 0.33, 0.22, -160, 90]] },
  "6": { width: 0.65, strokes: [[0.325, 0.325, 0.225, 0, 360], [0.1, 0.33, 0.42, 0.9]] },
  "7": { width: 0.6, strokes: [[0.1, 0.9, 0.5, 0.9], [0.5, 0.9, 0.2, 0.1]] },
  "8": { width: 0.6, strokes: [[0.3, 0.71, 0.19, 0, 360], [0.3, 0.31, 0.21, 0, 360]] },
  "9": { width: 0.65, strokes: [[0.325, 0.675, 0.225, 0, 360], [0.55, 0.67, 0.23, 0.1]] },
  " ": { width: 0.35, strokes: [] },
  ".": { width: 0.2, strokes: [dot(0.1, 0.1)] },
  ",": { width: 0.25, strokes: [[0.13, 0.13, 0.07, -0.08]] },
  "!": { width: 0.2, strokes: [[0.1, 0.42, 0.1, 0.9], dot(0.1, 0.1)] },
  "?": { width: 0.6, strokes: [[0.3, 0.7, 0.2, -60, 180], [0.4, 0.53, 0.3, 0.36], dot(0.3, 0.1)] },
  "-": { width: 0.5, strokes: [[0.1, 0.45, 0.4, 0.45]] },
  "+": { width: 0.6, strokes: [[0.1, 0.45, 0.5, 0.45], [0.3, 0.25, 0.3, 0.65]] },
  ":": { width: 0.2, strokes: [dot(0.1, 0.15), dot(0.1, 0.6)] },
  "'": { width: 0.2, strokes: [[0.1, 0.9, 0.1, 0.65]] },
  "/": { width: 0.55, strokes: [[0.1, 0.1, 0.45, 0.9]] },
  "(": { width: 0.4, strokes: [[0.55, 0.5, 0.45, 118, 242]] },
  ")": { width: 0.4, strokes: [[-0.15, 0.5, 0.45, -62, 62]] },
  "#": { width: 0.75, strokes: [[0.25, 0.1, 0.25, 0.9], [0.5, 0.1, 0.5, 0.9], [0.1, 0.33, 0.65, 0.33], [0.1, 0.67, 0.65, 0.67]] },
};

export const TEXT_CHARS = Object.keys(GLYPHS).join("");

export const hasGlyph = (ch: string) => Object.hasOwn(GLYPHS, ch);

const RAD = Math.PI / 180;

function strokeDist(s: Stroke, x: number, y: number): number {
  if (s.length === 4) {
    const [ax, ay, bx, by] = s, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    return Math.hypot(x - ax - dx * t, y - ay - dy * t);
  }
  const [cx, cy, r, from, to] = s;
  let a = Math.atan2(y - cy, x - cx) / RAD;
  while (a < from) a += 360;
  if (a <= to) return Math.abs(Math.hypot(x - cx, y - cy) - r);
  const ends = [from, to].map((d) => Math.hypot(x - cx - r * Math.cos(d * RAD), y - cy - r * Math.sin(d * RAD)));
  return Math.min(ends[0]!, ends[1]!);
}

export type Lettering = { width: number; distance: (x: number, y: number) => number };

export function lettering(text: string): Lettering {
  const placed: { x0: number; glyph: Glyph }[] = [];
  let x = 0;
  for (const ch of text) {
    const glyph = GLYPHS[ch];
    if (!glyph) throw new Error(`no glyph for ${JSON.stringify(ch)}`);
    placed.push({ x0: x, glyph });
    x += glyph.width + GAP;
  }
  const width = Math.max(0, x - GAP), mid = width / 2;
  const inked = placed.filter((p) => p.glyph.strokes.length > 0);
  return {
    width,
    distance: (px, py) => {
      const gx = px + mid, gy = py + 0.5;
      let best = Infinity;
      for (const { x0, glyph } of inked) {
        const lx = gx - x0, outside = Math.max(-lx, lx - glyph.width, -0.2 - gy, gy - 1, 0);
        if (outside >= best) continue;
        for (const s of glyph.strokes) best = Math.min(best, strokeDist(s, lx, gy) - STROKE);
      }
      return best;
    },
  };
}
