import type { Lighting } from "./lights.ts";
import type { Field } from "./raymarch.ts";

export const TONE_KEYS = ["exposure", "contrast", "gamma", "ambient", "key"] as const;
export type ToneKey = (typeof TONE_KEYS)[number];
export type Tone = Record<ToneKey, number>;

export const TONE_SPEC: Record<ToneKey, { min: number; max: number; initial: number; means: string }> = {
  exposure: { min: -3, max: 3, initial: 0, means: "stops: +1 doubles the light, -1 halves it" },
  contrast: { min: 0.25, max: 4, initial: 1, means: "S-curve around mid grey: above 1 pushes tones apart" },
  gamma: { min: 0.25, max: 4, initial: 1, means: "midtones: above 1 lifts them, below 1 sinks them" },
  ambient: { min: 0, max: 1, initial: 0.06, means: "light on every surface, shadows included" },
  key: { min: 0, max: 4, initial: 1, means: "strength of the main light: 0 off, 2 twice as strong" },
};

export const DEFAULT_TONE: Tone = { exposure: 0, contrast: 1, gamma: 1, ambient: 0.06, key: 1 };

export const MODES = ["dark", "light"] as const;
export type Mode = (typeof MODES)[number];

export const RAMP = " .:-=+*###";
const GAMMA: Record<Mode, number> = { dark: 0.8, light: 0.5 };
const LIFT = 0.4, INK_POW = 2.2, CONTOUR = 0.35, CREASE = { below: 0.985, tone: 0.5 };

export const LEVELS = 16;

export const FIELD: Record<Mode, string> = { dark: "#1c1c1c", light: "#f4f1ea" };
const INK: Record<Mode, { at: number; per: number }> = { dark: { at: 28, per: 64 }, light: { at: 60, per: -34 } };
const PHOTO: Record<Mode, { at: number; per: number }> = { dark: { at: 28, per: 64 }, light: { at: 12, per: 76 } };

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const levelOf = (b: number) => Math.max(0, Math.min(LEVELS - 1, Math.round(b * (LEVELS - 1))));
const greyHex = (pct: number) => `#${Math.round((clamp01(pct / 100)) * 255).toString(16).padStart(2, "0").repeat(3)}`;
export const inkHex = (mode: Mode, level: number) => greyHex(INK[mode].at + INK[mode].per * (level / (LEVELS - 1)));
export const photoHex = (mode: Mode, level: number) => greyHex(PHOTO[mode].at + PHOTO[mode].per * (level / (LEVELS - 1)));

export const toned = (light: Lighting, tone: Tone): Lighting => ({
  ...light,
  ambient: Math.max(0, light.ambient + tone.ambient - DEFAULT_TONE.ambient),
  diffuse: light.diffuse * tone.key,
  spec: light.spec * tone.key,
});

export function sCurve(x: number, c: number): number {
  if (c === 1) return x;
  const v = clamp01(x);
  return v < 0.5 ? 0.5 * Math.pow(2 * v, c) : 1 - 0.5 * Math.pow(2 - 2 * v, c);
}

export type Cell = { ch: string; level: number };
export type Glyphs = { cols: number; rows: number; cells: (Cell | null)[] };

type Cells = { cols: number; rows: number; lum: Float64Array; cover: Float64Array; scale: Float64Array };

function spread(f: Field, c: number, r: number): number {
  let x = 0, y = 0, z = 0;
  for (let yy = r * f.sy; yy < (r + 1) * f.sy; yy++)
    for (let xx = c * f.sx; xx < (c + 1) * f.sx; xx++) {
      const i = (yy * f.w + xx) * 3;
      x += f.normal[i]!;
      y += f.normal[i + 1]!;
      z += f.normal[i + 2]!;
    }
  return Math.hypot(x, y, z) / (f.sx * f.sy);
}

function cellsOf(f: Field, edges: boolean): Cells {
  const n = f.sx * f.sy, size = f.cols * f.rows;
  const lum = new Float64Array(size), cover = new Float64Array(size), scale = new Float64Array(size).fill(1);
  for (let r = 0; r < f.rows; r++)
    for (let c = 0; c < f.cols; c++) {
      let cv = 0, l = 0;
      for (let y = r * f.sy; y < (r + 1) * f.sy; y++)
        for (let x = c * f.sx; x < (c + 1) * f.sx; x++) {
          cv += f.cover[y * f.w + x]!;
          l += f.lum[y * f.w + x]!;
        }
      const i = r * f.cols + c;
      cover[i] = cv / n;
      lum[i] = cv > 0 ? l / cv : 0;
      if (edges && cv === n && spread(f, c, r) < CREASE.below) scale[i] = CREASE.tone;
    }
  return { cols: f.cols, rows: f.rows, lum, cover, scale };
}

function onEdge(cells: Cells, c: number, r: number): boolean {
  const { cols, rows, cover } = cells;
  if (cover[r * cols + c]! < 0.9) return true;
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const cc = c + dc, rr = r + dr;
    if (cc < 0 || rr < 0 || cc >= cols || rr >= rows || cover[rr * cols + cc] === 0) return true;
  }
  return false;
}

const litOf = (lum: number, tone: Tone, mode: Mode) => sCurve(clamp01(Math.pow(Math.max(0, lum), GAMMA[mode] / tone.gamma) * Math.pow(2, tone.exposure)), tone.contrast);

function mapCells(cells: Cells, mode: Mode, tone: Tone): Glyphs {
  const ramp = [...RAMP], top = ramp.length - 1;
  const out: (Cell | null)[] = [];
  for (let r = 0; r < cells.rows; r++)
    for (let c = 0; c < cells.cols; c++) {
      const i = r * cells.cols + c, cover = cells.cover[i]!;
      if (cover === 0) {
        out.push(null);
        continue;
      }
      const lit = litOf(cells.lum[i]!, tone, mode) * cells.scale[i]!, spreadBy = LIFT + (1 - LIFT) * cover;
      const amount = mode === "dark" ? lit * spreadBy : Math.max((1 - lit) * spreadBy, onEdge(cells, c, r) ? CONTOUR : 0);
      const slot = Math.max(1, Math.min(top, Math.round(amount * top)));
      out.push({ ch: ramp[slot]!, level: Math.min(1, Math.pow(amount, mode === "dark" ? INK_POW : 1)) });
    }
  return { cols: cells.cols, rows: cells.rows, cells: out };
}

export function glyphsOf(f: Field, tone: Tone, edges: boolean): Record<Mode, Glyphs> {
  const cells = cellsOf(f, edges);
  return { dark: mapCells(cells, "dark", tone), light: mapCells(cells, "light", tone) };
}

export const shadeHalf = (t: number, tone: Tone) => sCurve(Math.min(1, Math.pow(t, 1 / tone.gamma) * Math.pow(2, tone.exposure)), tone.contrast);
