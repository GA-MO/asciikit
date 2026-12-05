import type { GlSceneId } from "../14-webgl/gl-scenes.ts";

export const SEQUENCE: GlSceneId[] = ["torus", "sphere", "heart", "cube"];
export const HOLD = 2;
export const MORPH = 1;
export const LOOP = SEQUENCE.length * (HOLD + MORPH);
export const INTRO = 1.9;
export const STILL_AT = HOLD / 2;
const DRIFT = 0.3;
const TURN = Math.PI - DRIFT * (HOLD + MORPH);

const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

export type Shot = { a: GlSceneId; b: GlSceneId; mix: number; spin: number; drift: [number, number] };

export function shotAt(t: number): Shot {
  const lt = ((t % LOOP) + LOOP) % LOOP;
  const seg = Math.floor(lt / (HOLD + MORPH));
  const inSeg = lt - seg * (HOLD + MORPH);
  const a = SEQUENCE[seg % SEQUENCE.length]!, b = SEQUENCE[(seg + 1) % SEQUENCE.length]!;
  const mix = inSeg <= HOLD ? 0 : smoother((inSeg - HOLD) / MORPH);
  const phase = (lt / LOOP) * Math.PI * 2;
  const spin = DRIFT * (lt - HOLD / 2) + TURN * (seg + mix);
  return { a, b, mix, spin, drift: [0.9 * Math.sin(phase), 0.5 * Math.sin(phase * 2)] };
}
