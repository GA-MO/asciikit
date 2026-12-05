type Stroke = readonly [x1: number, y1: number, x2: number, y2: number] | readonly [cx: number, cy: number, r: number, from: number, to: number];
type Glyph = { width: number; strokes: readonly Stroke[] };

export const STROKE = 0.12;
const GAP = 0.14;

const O: Stroke[] = [[0.1, 0.35, 0.1, 0.65], [0.6, 0.35, 0.6, 0.65], [0.35, 0.65, 0.25, 0, 180], [0.35, 0.35, 0.25, 180, 360]];
const P: Stroke[] = [[0.1, 0.1, 0.1, 0.9], [0.1, 0.9, 0.35, 0.9], [0.35, 0.7, 0.2, -90, 90], [0.1, 0.5, 0.35, 0.5]];
const dot = (x: number, y: number): Stroke => [x, y, x, y];

const GLYPHS: Record<string, Glyph> = {
  A: { width: 0.8, strokes: [[0.1, 0.1, 0.4, 0.9], [0.4, 0.9, 0.7, 0.1], [0.24, 0.36, 0.56, 0.36]] },
  B: { width: 0.7, strokes: [[0.1, 0.1, 0.1, 0.9], [0.1, 0.9, 0.38, 0.9], [0.38, 0.7, 0.2, -90, 90], [0.1, 0.5, 0.4, 0.5], [0.4, 0.3, 0.2, -90, 90], [0.1, 0.1, 0.4, 0.1]] },
  C: { width: 0.7, strokes: [[0.35, 0.65, 0.25, 40, 180], [0.1, 0.35, 0.1, 0.65], [0.35, 0.35, 0.25, 180, 320]] },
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
  a: { width: 0.724, strokes: [[0.345, 0.365, 0.265, 0, 360], [0.609, 0.1, 0.609, 0.629]] },
  b: { width: 0.759, strokes: [[0.115, 0.1, 0.115, 0.9], [0.38, 0.365, 0.265, 0, 360]] },
  c: { width: 0.69, strokes: [[0.38, 0.365, 0.265, 40, 320]] },
  d: { width: 0.724, strokes: [[0.345, 0.365, 0.265, 0, 360], [0.609, 0.1, 0.609, 0.9]] },
  e: { width: 0.759, strokes: [[0.38, 0.365, 0.265, 0, 325], [0.115, 0.365, 0.644, 0.365]] },
  f: { width: 0.598, strokes: [[0.253, 0.1, 0.253, 0.813], [0.46, 0.813, 0.207, 90, 180], [0.092, 0.583, 0.483, 0.583]] },
  g: { width: 0.713, strokes: [[0.345, 0.399, 0.241, 0, 360], [0.586, 0.629, 0.586, -0.015], [0.345, -0.015, 0.241, 200, 360]] },
  h: { width: 0.736, strokes: [[0.115, 0.1, 0.115, 0.9], [0.368, 0.399, 0.253, 0, 180], [0.621, 0.399, 0.621, 0.1]] },
  i: { width: 0.23, strokes: [[0.115, 0.1, 0.115, 0.629], dot(0.115, 0.905)] },
  j: { width: 0.414, strokes: [[0.287, 0.629, 0.287, 0.008], [0.092, 0.008, 0.196, 180, 360], dot(0.287, 0.905)] },
  k: { width: 0.69, strokes: [[0.115, 0.1, 0.115, 0.9], [0.115, 0.33, 0.575, 0.629], [0.276, 0.433, 0.598, 0.1]] },
  l: { width: 0.23, strokes: [[0.115, 0.1, 0.115, 0.9]] },
  m: { width: 1.058, strokes: [[0.115, 0.1, 0.115, 0.629], [0.322, 0.422, 0.207, 0, 180], [0.529, 0.422, 0.529, 0.1], [0.736, 0.422, 0.207, 0, 180], [0.943, 0.422, 0.943, 0.1]] },
  n: { width: 0.736, strokes: [[0.115, 0.1, 0.115, 0.629], [0.368, 0.399, 0.253, 0, 180], [0.621, 0.399, 0.621, 0.1]] },
  o: { width: 0.759, strokes: [[0.38, 0.365, 0.265, 0, 360]] },
  p: { width: 0.759, strokes: [[0.115, 0.629, 0.115, -0.245], [0.38, 0.365, 0.265, 0, 360]] },
  q: { width: 0.724, strokes: [[0.345, 0.365, 0.265, 0, 360], [0.609, 0.629, 0.609, -0.245]] },
  r: { width: 0.517, strokes: [[0.115, 0.1, 0.115, 0.629], [0.368, 0.376, 0.253, 90, 180]] },
  s: { width: 0.66, strokes: [[0.33, 0.48, 0.17, 25, 270], [0.33, 0.25, 0.17, -155, 90]] },
  t: { width: 0.575, strokes: [[0.253, 0.905, 0.253, 0.261], [0.46, 0.261, 0.207, 180, 270], [0.069, 0.629, 0.506, 0.629]] },
  u: { width: 0.736, strokes: [[0.115, 0.629, 0.115, 0.353], [0.368, 0.353, 0.253, 180, 360], [0.621, 0.629, 0.621, 0.1]] },
  v: { width: 0.759, strokes: [[0.115, 0.629, 0.38, 0.1], [0.38, 0.1, 0.644, 0.629]] },
  w: { width: 0.966, strokes: [[0.115, 0.629, 0.287, 0.1], [0.287, 0.1, 0.483, 0.502], [0.483, 0.502, 0.678, 0.1], [0.678, 0.1, 0.851, 0.629]] },
  x: { width: 0.713, strokes: [[0.115, 0.629, 0.598, 0.1], [0.115, 0.1, 0.598, 0.629]] },
  y: { width: 0.759, strokes: [[0.115, 0.629, 0.38, 0.1], [0.644, 0.629, 0.23, -0.302]] },
  z: { width: 0.69, strokes: [[0.115, 0.629, 0.575, 0.629], [0.575, 0.629, 0.115, 0.1], [0.115, 0.1, 0.575, 0.1]] },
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

export const WEIGHT = { min: 0.05, max: 0.16, initial: STROKE };

const slab = (along: number, across: number, halfLength: number, w: number) => {
  const qa = Math.abs(along) - halfLength, qc = Math.abs(across) - w;
  return Math.hypot(Math.max(qa, 0), Math.max(qc, 0)) + Math.min(Math.max(qa, qc), 0);
};

function strokeDist(s: Stroke, x: number, y: number, w: number): number {
  if (s.length === 4) {
    const [ax, ay, bx, by] = s, l = Math.hypot(bx - ax, by - ay), ux = l === 0 ? 1 : (bx - ax) / l, uy = l === 0 ? 0 : (by - ay) / l;
    const px = x - (ax + bx) / 2, py = y - (ay + by) / 2;
    return slab(px * ux + py * uy, px * uy - py * ux, l / 2 + w, w);
  }
  const [cx, cy, r, from, to] = s;
  let a = Math.atan2(y - cy, x - cx) / RAD;
  while (a < from) a += 360;
  if (a <= to) return Math.abs(Math.hypot(x - cx, y - cy) - r) - w;
  const end = a - to < from + 360 - a ? to : from, sign = end === to ? 1 : -1;
  const ex = cx + r * Math.cos(end * RAD), ey = cy + r * Math.sin(end * RAD), tx = -Math.sin(end * RAD) * sign, ty = Math.cos(end * RAD) * sign;
  const along = (x - ex) * tx + (y - ey) * ty, across = (x - ex) * ty - (y - ey) * tx;
  return along <= 0 ? Math.abs(across) - w : slab(along, across, 0, w);
}

export type Lettering = { width: number; distance: (x: number, y: number) => number };

export function lettering(text: string, weight: number = WEIGHT.initial): Lettering {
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
        const lx = gx - x0, outside = Math.max(-lx, lx - glyph.width, -0.4 - gy, gy - 1, 0);
        if (outside >= best) continue;
        for (const s of glyph.strokes) best = Math.min(best, strokeDist(s, lx, gy, weight));
      }
      return best;
    },
  };
}
