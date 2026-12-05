export const TONE_KEYS = ["exposure", "contrast", "gamma", "ambient", "key"] as const;
export type ToneKey = (typeof TONE_KEYS)[number];
export type Tone = Record<ToneKey, number>;

export type Range = { min: number; max: number; step: number; initial: number; label: string; means: string };

export const TONE_SPEC: Record<ToneKey, Range> = {
  exposure: { min: -3, max: 3, step: 0.1, initial: 0, label: "Brightness", means: "exposure in stops: +1 doubles the light, -1 halves it" },
  contrast: { min: 0.25, max: 4, step: 0.05, initial: 1, label: "Contrast", means: "S-curve around mid grey: above 1 pushes tones apart, below 1 flattens them" },
  gamma: { min: 0.25, max: 4, step: 0.05, initial: 1, label: "Midtones", means: "midtone gamma on top of the tuned curve: above 1 lifts midtones, below 1 sinks them" },
  ambient: { min: 0, max: 1, step: 0.01, initial: 0.06, label: "Ambient", means: "light that reaches every surface, shadows included" },
  key: { min: 0, max: 4, step: 0.05, initial: 1, label: "Light strength", means: "strength of the main point light: 0 is off, 2 is twice the tuned light" },
};

export const DEFAULT_TONE: Tone = { exposure: 0, contrast: 1, gamma: 1, ambient: 0.06, key: 1 };

export const BGS = ["dark", "light", "auto"] as const;
export type Bg = (typeof BGS)[number];
export type Mode = Exclude<Bg, "auto">;
export const isBg = (s: string): s is Bg => BGS.some((b) => b === s);

export type Look = {
  ramp: string;
  gamma: number;
  lightGamma: number;
  black: number;
  lift: number;
  blank: number;
  fgPow: number;
  lineLit: number;
  ambient: number;
  contour: number;
};

export const INK: Record<Mode, { field: [number, number, number]; at: number; per: number }> = {
  dark: { field: [0x1c, 0x1c, 0x1c], at: 28, per: 64 },
  light: { field: [0xf4, 0xf1, 0xea], at: 60, per: -34 },
};

const hex2 = (x: number) => x.toString(16).padStart(2, "0");
export const FIELD_HEX: Record<Mode, string> = { dark: `#${INK.dark.field.map(hex2).join("")}`, light: `#${INK.light.field.map(hex2).join("")}` };

const clamp = (x: number) => Math.max(0, Math.min(1, x));

export function sCurve(x: number, c: number): number {
  if (c === 1) return x;
  const v = clamp(x);
  return v < 0.5 ? 0.5 * Math.pow(2 * v, c) : 1 - 0.5 * Math.pow(2 - 2 * v, c);
}

export function litOf(lum: number, tone: Tone, look: Look, mode: Mode): number {
  const raw = clamp((Math.pow(Math.max(0, lum), (mode === "dark" ? look.gamma : look.lightGamma) / tone.gamma) * Math.pow(2, tone.exposure) - look.black) / (1 - look.black));
  return sCurve(raw, tone.contrast);
}

export type Ink = { slot: number; level: number } | null;

export function inkOf(mode: Mode, lit: number, cover: number, edge: boolean, look: Look): Ink {
  const n = look.ramp.length - 1;
  const spread = look.lift + (1 - look.lift) * cover;
  const amount = mode === "dark" ? lit * spread : Math.max((1 - lit) * spread, edge ? look.contour : 0);
  if (mode === "dark" && amount < look.blank) return null;
  const slot = Math.max(1, Math.min(n, Math.round(amount * n)));
  return { slot, level: Math.min(1, Math.pow(amount, mode === "dark" ? look.fgPow : 1)) };
}

export const PHOTO: Record<Mode, { at: number; per: number }> = {
  dark: { at: 28, per: 64 },
  light: { at: 12, per: 76 },
};

export const photoGrey = (mode: Mode, level: number): number => PHOTO[mode].at + PHOTO[mode].per * clamp(level);

export function inkGrey(mode: Mode, level: number): number {
  const b = clamp(level);
  return INK[mode].at + INK[mode].per * b;
}
