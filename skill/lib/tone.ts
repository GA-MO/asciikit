import type { Lighting } from "./lights.ts";
import type { Blocks, Half } from "./photo.ts";
import { SURFACE, type Field } from "./raymarch.ts";

export const TONE_KEYS = ["exposure", "contrast", "gamma", "ambient", "key", "floor", "rim"] as const;
export type ToneKey = (typeof TONE_KEYS)[number];
export type Tone = Record<ToneKey, number>;

export const TONE_SPEC: Record<ToneKey, { min: number; max: number; initial: number; means: string }> = {
  exposure: { min: -3, max: 3, initial: 0, means: "stops: +1 doubles the light, -1 halves it" },
  contrast: { min: 0.25, max: 4, initial: 1, means: "S-curve around mid grey: above 1 pushes tones apart" },
  gamma: { min: 0.25, max: 4, initial: 1, means: "midtones: above 1 lifts them, below 1 sinks them" },
  ambient: { min: 0, max: 1, initial: 0.06, means: "light on every surface, shadows included" },
  key: { min: 0, max: 4, initial: 1, means: "strength of the main light: 0 off, 2 twice as strong" },
  floor: { min: 0, max: 0.6, initial: 0, means: "on the dark field, surface cells darker than this stay blank, so shadows open into the field" },
  rim: { min: 0, max: 2, initial: 0, means: "a rim light from behind: a bright edge round the silhouette, so glossy and dark surfaces do not sink into the dark field" },
};

export const DEFAULT_TONE: Tone = { exposure: 0, contrast: 1, gamma: 1, ambient: 0.06, key: 1, floor: 0, rim: 0 };

export const MODES = ["dark", "light"] as const;
export type Mode = (typeof MODES)[number];

export const RAMPS: Record<"full" | "capped", Record<"dark" | "light", string>> = { full: { dark: " .:-=+*#%@", light: " .:-=+*###" }, capped: { dark: " .:-=+*###", light: " .:-=+*###" } };
export const RAMP = RAMPS.full.dark;
const GAMMA: Record<Mode, number> = { dark: 0.8, light: 0.5 };
const LIFT = 0.4, CONTOUR = 0.35, CREASE = { below: 0.985, tone: 0.5 };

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
  back: tone.rim,
});

export function sCurve(x: number, c: number): number {
  if (c === 1) return x;
  const v = clamp01(x);
  return v < 0.5 ? 0.5 * Math.pow(2 * v, c) : 1 - 0.5 * Math.pow(2 - 2 * v, c);
}

export type Cell = { ch: string; level: number };
export type Glyphs = { cols: number; rows: number; cells: (Cell | null)[] };

type Cells = { cols: number; rows: number; lum: Float64Array; cover: Float64Array; scale: Float64Array; glow: Float64Array; shade: Float64Array; light: Uint8Array };

const PRINT = { ramp: " .:-", lift: 0.8, at: 0.1, per: 0.35, glassBelow: 0.75 };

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

function cellsOf(f: Field, edges: boolean, mode: Mode): Cells {
  const n = f.sx * f.sy, size = f.cols * f.rows, print = mode === "light";
  const lum = new Float64Array(size), cover = new Float64Array(size), scale = new Float64Array(size).fill(1), glow = new Float64Array(size), shade = new Float64Array(size), light = new Uint8Array(size);
  for (let r = 0; r < f.rows; r++)
    for (let c = 0; c < f.cols; c++) {
      let cv = 0, l = 0, g = 0, sh = 0, solid = 0;
      for (let y = r * f.sy; y < (r + 1) * f.sy; y++)
        for (let x = c * f.sx; x < (c + 1) * f.sx; x++) {
          const j = y * f.w + x, surface = f.surface[j];
          if (print && surface === SURFACE.ground) {
            sh += f.shade[j]!;
            continue;
          }
          const v = f.lum[j]!, k = f.cover[j]!;
          if (surface !== SURFACE.emit) solid += k;
          cv += k;
          l += k * (print && surface === SURFACE.glass && v < PRINT.glassBelow ? 1 - v : v);
          g += k * f.glow[j]!;
        }
      const i = r * f.cols + c;
      cover[i] = cv / n;
      lum[i] = cv > 0 ? l / cv : 0;
      glow[i] = cv > 0 ? g / cv : 0;
      shade[i] = sh / n;
      light[i] = cv > 0 && solid === 0 ? 1 : 0;
      if (edges && cv === n && spread(f, c, r) < CREASE.below) scale[i] = CREASE.tone;
    }
  return { cols: f.cols, rows: f.rows, lum, cover, scale, glow, shade, light };
}

function printShadow(shade: number): Cell | null {
  const top = PRINT.ramp.length - 1, slot = Math.min(top, Math.round(Math.pow(shade, PRINT.lift) * top));
  return slot < 1 ? null : { ch: PRINT.ramp[slot]!, level: PRINT.at + PRINT.per * shade };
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

const HALO = { reach: 4, falloff: 1.3, strength: 0.75, floor: 0.08 };

function haloOf(cells: Cells): Float64Array {
  const { cols, rows } = cells, out = new Float64Array(cols * rows);
  const lit: number[] = [];
  for (let i = 0; i < cols * rows; i++) if (cells.glow[i]! > 0) lit.push(i);
  if (lit.length === 0) return out;
  const R = HALO.reach, aspect = 0.902 / 1.125;
  for (const j of lit) {
    const g = cells.glow[j]! * cells.cover[j]!, cj = j % cols, rj = (j - cj) / cols;
    for (let dr = -R; dr <= R; dr++)
      for (let dc = -R; dc <= R; dc++) {
        const c = cj + dc, r = rj + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const i = r * cols + c, v = g * Math.exp(-Math.hypot(dc * aspect, dr) / HALO.falloff);
        if (v > out[i]!) out[i] = v;
      }
  }
  return out;
}

function mapCells(cells: Cells, mode: Mode, tone: Tone, ramps: Lighting["ramp"]): Glyphs {
  const ramp = [...RAMPS[ramps][mode]], top = ramp.length - 1;
  const out: (Cell | null)[] = [];
  const halo = haloOf(cells);
  for (let r = 0; r < cells.rows; r++)
    for (let c = 0; c < cells.cols; c++) {
      const i = r * cells.cols + c, cover = cells.cover[i]!;
      if (cover === 0) {
        const shadow = mode === "light" ? printShadow(cells.shade[i]!) : null;
        if (shadow) {
          out.push(shadow);
          continue;
        }
        const amount = halo[i]! * HALO.strength * Math.pow(2, tone.exposure);
        out.push(amount < HALO.floor ? null : { ch: ramp[Math.max(1, Math.min(3, Math.round(amount * top)))]!, level: Math.min(1, amount) });
        continue;
      }
      const lit = litOf(cells.lum[i]!, tone, mode) * cells.scale[i]!, spreadBy = LIFT + (1 - LIFT) * cover;
      const inked = sCurve(clamp01(cells.glow[i]! * Math.pow(2, tone.exposure)), tone.contrast) * spreadBy;
      const amount = mode === "dark" ? lit * spreadBy : cells.light[i] ? inked : Math.max((1 - lit) * spreadBy, onEdge(cells, c, r) ? CONTOUR : 0, inked);
      if (mode === "dark" && amount < tone.floor) {
        out.push(null);
        continue;
      }
      const slot = Math.max(1, Math.min(top, Math.round(amount * top)));
      out.push({ ch: ramp[slot]!, level: Math.min(1, amount) });
    }
  return { cols: cells.cols, rows: cells.rows, cells: out };
}

export function glyphsOf(f: Field, tone: Tone, edges: boolean, ramps: Lighting["ramp"] = "full"): Record<Mode, Glyphs> {
  return { dark: mapCells(cellsOf(f, edges, "dark"), "dark", tone, ramps), light: mapCells(cellsOf(f, edges, "light"), "light", tone, ramps) };
}

const SOLID_HALF = { on: 0.3, gamma: 0.8, lift: 0.3 };

export function blocksOf(f: Field, tone: Tone): Blocks {
  const half = (c: number, r: number, from: number, to: number): Half => {
    let lum = 0, cover = 0, n = 0;
    for (let y = r * f.sy + from; y < r * f.sy + to; y++)
      for (let x = c * f.sx; x < (c + 1) * f.sx; x++) {
        const j = y * f.w + x;
        cover += f.cover[j]!;
        lum += f.cover[j]! * Math.max(f.lum[j]!, f.glow[j]!);
        n++;
      }
    const frac = cover / n;
    if (frac <= SOLID_HALF.on) return null;
    const v = shadeHalf(Math.pow(lum / cover, SOLID_HALF.gamma) * (SOLID_HALF.lift + (1 - SOLID_HALF.lift) * frac), tone);
    return v < tone.floor ? null : v;
  };
  const top: Half[] = [], bottom: Half[] = [], mid = Math.floor(f.sy / 2);
  for (let r = 0; r < f.rows; r++)
    for (let c = 0; c < f.cols; c++) {
      top.push(half(c, r, 0, mid));
      bottom.push(half(c, r, mid, f.sy));
    }
  return { cols: f.cols, rows: f.rows, top, bottom };
}

export const shadeHalf = (t: number, tone: Tone) => sCurve(Math.min(1, Math.pow(t, 1 / tone.gamma) * Math.pow(2, tone.exposure)), tone.contrast);
