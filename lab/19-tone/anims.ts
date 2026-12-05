import type { GlSceneId } from "../14-webgl/gl-scenes.ts";

export type Vec3 = [number, number, number];
export type Spot = { aim: Vec3; open: number };
export type Light = { at: Vec3; key: number; ambient: number; spot: Spot | null };

export const ANIM_IDS = ["orbit", "breathe", "spot", "follow"] as const;
export type AnimId = (typeof ANIM_IDS)[number];
export const isAnimId = (s: string): s is AnimId => ANIM_IDS.some((a) => a === s);

export type Anim = { id: AnimId; label: string; seconds: number; still: number; about: string; clip: GlSceneId };

export const REST: Vec3 = [-3, 3.5, -3.5];

export const ANIMS: Record<AnimId, Anim> = {
  orbit: { id: "orbit", label: "Orbit", seconds: 8, still: 0, about: "the light circles the object, so highlights and shadows travel round it", clip: "torus" },
  breathe: { id: "breathe", label: "Breathe", seconds: 6, still: 3, about: "the light rises and falls in strength", clip: "heart" },
  spot: { id: "spot", label: "Spotlight", seconds: 8, still: 6.2, about: "a narrow spot wakes in the dark, sweeps across the object, then opens to full light", clip: "logo" },
  follow: { id: "follow", label: "Follow", seconds: 8, still: 0, about: "the light follows the pointer or finger", clip: "cube" },
};

const TAU = Math.PI * 2;
const smoother = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const between = (t: number, a: number, b: number) => smoother((t - a) / (b - a));
const mixV = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const wrap = (t: number, period: number) => ((t % period) + period) % period;

export function orbitAt(t: number, base: Vec3): Light {
  const a = Math.atan2(base[2], base[0]) + (TAU * wrap(t, ANIMS.orbit.seconds)) / ANIMS.orbit.seconds, r = Math.hypot(base[0], base[2]);
  return { at: [r * Math.cos(a), base[1], r * Math.sin(a)], key: 1, ambient: 1, spot: null };
}

export function breatheAt(t: number, base: Vec3): Light {
  const k = 0.5 - 0.5 * Math.cos((TAU * wrap(t, ANIMS.breathe.seconds)) / ANIMS.breathe.seconds);
  return { at: base, key: 0.15 + 0.85 * k, ambient: 1, spot: null };
}

const SWEEP_FROM: Vec3 = [-2.6, 1.4, 0], SWEEP_TO: Vec3 = [2.4, -1.2, 0], CENTRE: Vec3 = [0, 0, 0];

export function spotAt(t: number, base: Vec3): Light {
  const s = wrap(t, ANIMS.spot.seconds);
  const out = between(s, 0.3, 1.3), sweep = between(s, 1.3, 4.2), home = between(s, 4.2, 5.6), close = between(s, 7, 7.85);
  const aim = mixV(mixV(mixV(CENTRE, SWEEP_FROM, out), SWEEP_TO, sweep), CENTRE, home);
  const open = home * (1 - close);
  return { at: base, key: between(s, 0, 0.6) * (1 - between(s, 7.6, 8)), ambient: 0.25 + 0.75 * open, spot: { aim, open } };
}

export function pathAt(t: number): [number, number] {
  const a = (TAU * wrap(t, ANIMS.follow.seconds)) / ANIMS.follow.seconds;
  return [0.5 + 0.36 * Math.sin(a), 0.5 - 0.3 * Math.sin(2 * a) - 0.1 * Math.cos(a)];
}

export function pointerLight(x: number, y: number): Vec3 {
  const nx = Math.max(-1.4, Math.min(1.4, x * 2 - 1)), ny = Math.max(-1.4, Math.min(1.4, y * 2 - 1));
  return [nx * 4.2, -ny * 3.6, REST[2]];
}

export function lightAt(id: AnimId, t: number, follow: Vec3, base: Vec3): Light {
  if (id === "orbit") return orbitAt(t, base);
  if (id === "breathe") return breatheAt(t, base);
  if (id === "spot") return spotAt(t, base);
  return { at: follow, key: 1, ambient: 1, spot: null };
}
