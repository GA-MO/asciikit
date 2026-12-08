import type { V } from "./vec.ts";

export type Lighting = {
  kind: "point" | "directional";
  at: V;
  falloff: number;
  ambient: number;
  diffuse: number;
  spec: number;
  specPow: number;
  rim: number;
  back: number;
  ramp: "full" | "capped";
};

const POINT = { kind: "point", falloff: 5.5, ambient: 0.06, diffuse: 0.75, spec: 0.6, specPow: 40, rim: 0.12, back: 0, ramp: "full" } as const;
const FLAT = { kind: "directional", falloff: 1, ambient: 0.06, spec: 0, specPow: 40, rim: 0.12, back: 0, ramp: "capped" } as const;

export const LIGHTS = {
  "upper-left": { ...POINT, at: [-3, 3.5, -3.5] },
  "upper-right": { ...POINT, at: [3, 3.5, -3.5] },
  top: { ...POINT, at: [0, 5, -1.5] },
  front: { ...POINT, at: [-0.8, 1.2, -5.5] },
  faces: { ...FLAT, at: [-0.215, 0.512, -0.832], diffuse: 0.978 },
  "front-flat": { ...FLAT, at: [-0.35, 0.45, -0.82], diffuse: 0.95 },
  close: { ...POINT, at: [-0.45, 2.6, -2.4], falloff: 3.2, spec: 0.8, specPow: 20 },
  side: { ...POINT, at: [-5, 1.2, -1.2], rim: 0.05 },
} satisfies Record<string, Lighting>;

export type LightName = keyof typeof LIGHTS;

export const LIGHT_NAMES = Object.keys(LIGHTS).filter((k): k is LightName => Object.hasOwn(LIGHTS, k));

export const isLightName = (x: unknown): x is LightName => typeof x === "string" && LIGHT_NAMES.some((n) => n === x);

export type LightSpec = LightName | { at: readonly [number, number, number] };

export const LIGHT_REACH = { min: 1.5, max: 50 };

export const lighting = (spec: LightSpec): Lighting => (typeof spec === "string" ? LIGHTS[spec] : { ...POINT, at: [spec.at[0], spec.at[1], spec.at[2]] });
