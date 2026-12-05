import { CAMERA_Z, FOCAL, LIGHT, LOOKS, type Look } from "../core/frame.ts";
import type { V } from "../core/vec.ts";

export type LookId = Look | "plain" | "ref";
export type LookSpec = { id: LookId; css: Look; advance: number; spacing: number; line: number; sx: number; sy: number };

export const LOOK_SPECS: Record<LookId, LookSpec> = {
  spaced: { id: "spaced", css: "spaced", ...LOOKS.spaced },
  tight: { id: "tight", css: "tight", ...LOOKS.tight },
  braille: { id: "braille", css: "braille", ...LOOKS.braille },
  plain: { id: "plain", css: "tight", advance: 0.602, spacing: 0, line: 1.2, sx: 6, sy: 12 },
  ref: { id: "ref", css: "tight", advance: 0.602, spacing: 0.1, line: 1.4, sx: 6, sy: 12 },
};

export type Torus = { yaw: number; tilt: number; roll: number; R: number; r: number; at: [number, number]; line: [V, V]; lineR: number; zoom: number };

export type Turn = readonly ["x" | "y" | "z", number];
export type Stage = { turns: Turn[]; zoom: number };

export type Params = {
  stage?: Stage;
  crease?: { below: number; tone: number };
  look: LookId;
  cols: number;
  rows: number;
  torus: Torus;
  camera: number;
  focal: number;
  light: V;
  fill: [V, number];
  directional: boolean;
  falloff: number;
  ambient: number;
  diffuse: number;
  wrap: number;
  shadow: number;
  ao: number;
  spec: number;
  specPow: number;
  rim: number;
  gamma: number;
  gain: number;
  black: number;
  lift: number;
  blank: number;
  localBlank: { below: number; contrast: number; reach: "all" | "outside" };
  fg: [number, number];
  ramp: string;
  lineGain: number;
  lineLit: number;
  legacyRampCover: boolean;
  edgeSet: string;
  edgeCover: number;
  edgeDepth: number;
  edgeId: boolean;
  contrast: [number, number];
};

export const BASELINE: Params = {
  look: "spaced",
  cols: 64,
  rows: 0,
  torus: { yaw: 0, tilt: 1.05, roll: -0.35, R: 1, r: 0.32, at: [0, 0], line: [[-2.4, -1.9, 0.3], [2.4, 1.9, -0.3]], lineR: 0.025, zoom: 1 },
  camera: CAMERA_Z,
  focal: FOCAL,
  light: LIGHT,
  fill: [[6, 0, 0], 0],
  directional: false,
  falloff: 5.5,
  ambient: 0.06,
  diffuse: 0.75,
  wrap: 0,
  shadow: 1,
  ao: 2.5,
  spec: 0.6,
  specPow: 40,
  rim: 0.12,
  gamma: 0.8,
  gain: 1,
  black: 0,
  lift: 0.4,
  blank: 0,
  localBlank: { below: 0, contrast: 0, reach: "all" },
  fg: [1, 1],
  ramp: " .:-=+*#%@",
  lineGain: 1,
  lineLit: 0,
  legacyRampCover: false,
  edgeSet: " .,:;'\"`-_~=+*/\\|()<>^",
  edgeCover: 0.9,
  edgeDepth: 0.35,
  edgeId: true,
  contrast: [1.6, 2.2],
};
