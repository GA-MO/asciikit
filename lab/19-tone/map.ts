import { BLANK, makeArt, type Art } from "../core/art.ts";
import type { Field } from "../core/field.ts";
import { BASELINE, LOOK_SPECS, type Params } from "../13-hillclimb/params.ts";
import { fieldOf } from "../13-hillclimb/render.ts";
import { directed, type Use } from "../13-hillclimb/direction.ts";
import { spread } from "../13-hillclimb/mapper.ts";
import { TUNED } from "../13-hillclimb/rounds.ts";
import type { Scene } from "../scenes.ts";
import { DEFAULT_TONE, inkOf, litOf, type Look, type Mode, type Tone } from "./spec.ts";

export const TONE_PARAMS: Params = {
  ...BASELINE,
  look: "spaced",
  gamma: TUNED.gamma,
  gain: BASELINE.gain,
  black: TUNED.black,
  lift: TUNED.lift,
  blank: TUNED.blank,
  fg: TUNED.fg,
  ramp: TUNED.ramp,
  edgeSet: TUNED.edgeSet,
  lineGain: TUNED.lineGain,
  lineLit: TUNED.lineLit,
};

export const CONTOUR = 0.35;
export const LIGHT_GAMMA = 0.5;

export const LOOK: Look = {
  ramp: TONE_PARAMS.ramp,
  gamma: TONE_PARAMS.gamma,
  lightGamma: LIGHT_GAMMA,
  black: TONE_PARAMS.black,
  lift: TONE_PARAMS.lift,
  blank: TONE_PARAMS.blank,
  fgPow: TONE_PARAMS.fg[1],
  lineLit: TONE_PARAMS.lineLit,
  ambient: TONE_PARAMS.ambient,
  contour: CONTOUR,
};

if (TONE_PARAMS.fg[0] !== 1 || TONE_PARAMS.edgeSet.trim() !== "" || TONE_PARAMS.localBlank.below !== 0 || TONE_PARAMS.gain !== 1)
  throw new Error("13-hillclimb's tone variant changed shape (fg gain, edge set, local blank or gain); update lab/19-tone/map.ts to match it");

export const sceneParams = (scene: Scene["id"], use: Use = "still"): Params => directed(TONE_PARAMS, scene, undefined, use);

export const lightParams = (tone: Tone, cols: number, scene: Scene["id"], use: Use = "still"): Params => {
  const base = sceneParams(scene, use);
  return {
    ...base,
    gamma: TONE_PARAMS.gamma,
    gain: TONE_PARAMS.gain,
    black: TONE_PARAMS.black,
    lift: TONE_PARAMS.lift,
    blank: TONE_PARAMS.blank,
    fg: TONE_PARAMS.fg,
    ramp: TONE_PARAMS.ramp,
    cols,
    ambient: base.ambient + tone.ambient - TONE_PARAMS.ambient,
    diffuse: base.diffuse * tone.key,
    spec: base.spec * tone.key,
  };
};

export async function litCells(scene: Scene, tone: Tone, cols: number): Promise<Cells> {
  return cellsOf(await litField(scene, tone, cols), lightParams(tone, cols, scene.id).crease);
}

export async function litField(scene: Scene, tone: Tone, cols: number): Promise<Field> {
  const f = await fieldOf(scene, lightParams(tone, cols, scene.id));
  if (scene.id === "torus")
    for (let i = 0; i < f.lum.length; i++)
      if (f.id[i] === 2) f.lum[i] = Math.max(0, Math.min(1, f.lum[i]! * tone.key + tone.ambient - TONE_PARAMS.ambient));
  return f;
}

export type Cells = { cols: number; rows: number; lum: Float64Array; cover: Float64Array; scale: Float64Array };

export function cellsOf(f: Field, crease?: Params["crease"]): Cells {
  const n = f.sx * f.sy;
  const lum = new Float64Array(f.cols * f.rows), cover = new Float64Array(f.cols * f.rows), scale = new Float64Array(f.cols * f.rows).fill(1);
  for (let r = 0; r < f.rows; r++)
    for (let c = 0; c < f.cols; c++) {
      let cv = 0, l = 0;
      for (let y = r * f.sy; y < (r + 1) * f.sy; y++)
        for (let x = c * f.sx; x < (c + 1) * f.sx; x++) {
          cv += f.cover[y * f.w + x]!;
          l += f.lum[y * f.w + x]!;
        }
      cover[r * f.cols + c] = cv / n;
      lum[r * f.cols + c] = cv > 0 ? l / cv : 0;
      if (crease && cv === n && spread(f, c, r) < crease.below) scale[r * f.cols + c] = crease.tone;
    }
  return { cols: f.cols, rows: f.rows, lum, cover, scale };
}

export function onEdge(cells: Cells, c: number, r: number): boolean {
  const { cols, rows, cover } = cells;
  if (cover[r * cols + c]! < 0.9) return true;
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const cc = c + dc, rr = r + dr;
    if (cc < 0 || rr < 0 || cc >= cols || rr >= rows || cover[rr * cols + cc] === 0) return true;
  }
  return false;
}

export function mapCells(cells: Cells, mode: Mode, tone: Tone = DEFAULT_TONE, look: Look = LOOK): Art {
  const ramp = [...look.ramp];
  return makeArt(LOOK_SPECS.spaced.css, cells.cols, cells.rows, (c, r) => {
    const i = r * cells.cols + c, cover = cells.cover[i]!;
    if (cover === 0) return BLANK;
    const ink = inkOf(mode, litOf(cells.lum[i]!, tone, look, mode) * cells.scale[i]!, cover, mode === "light" && onEdge(cells, c, r), look);
    return ink ? { ch: ramp[ink.slot]!, fg: ink.level, bg: 0 } : BLANK;
  });
}

export async function renderTone(scene: Scene, mode: Mode, tone: Tone = DEFAULT_TONE, cols = 64): Promise<Art> {
  return mapCells(await litCells(scene, tone, cols), mode, tone);
}
