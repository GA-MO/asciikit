import { scene as still } from "../../skill/examples/still-life.ts";
import type { Scene } from "../../skill/lib/scene.ts";
import type { Tone } from "../../skill/lib/tone.ts";

export const prompt = "Drawing-class still life on a seamless floor: a plaster cube, a clear glass ball and a polished black egg, with a short column at the back, one soft key light from the upper left. Drawn again for every setting of four dials: exposure, key light, ambient light and contrast.";

export const DIALS = [
  { key: "exposure", label: "Exposure", values: [-1, 0, 1] },
  { key: "key", label: "Key", values: [0.5, 1, 2] },
  { key: "ambient", label: "Ambient", values: [0, 0.12, 0.35] },
  { key: "contrast", label: "Contrast", values: [0.7, 1, 1.6] },
] as const satisfies readonly { key: keyof Tone; label: string; values: readonly number[] }[];

export const COMBOS = DIALS.reduce((n, d) => n * d.values.length, 1);

export function toneAt(k: number): Partial<Tone> {
  const out: Partial<Tone> = {};
  let rest = k;
  for (const d of [...DIALS].reverse()) {
    out[d.key] = d.values[rest % d.values.length];
    rest = Math.floor(rest / d.values.length);
  }
  return out;
}

export const scene = (t: number): Scene => ({ ...still, tone: toneAt(Math.round(t * COMBOS)), cols: 120 });
