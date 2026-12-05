import { lighting } from "./lights.ts";
import { photoBlocks, type Blocks } from "./photo.ts";
import { frameAround, gridFor, march, solidPoints } from "./raymarch.ts";
import { COLS, type Framed, type Image, type Parsed } from "./scene.ts";
import { boxAround, solidOf } from "./solid.ts";
import { DEFAULT_TONE, glyphsOf, toned, type Glyphs, type Mode, type Tone } from "./tone.ts";

export type Picture = { kind: "glyphs"; modes: Record<Mode, Glyphs> } | { kind: "blocks"; blocks: Blocks };

export type Ready = Exclude<Parsed, { kind: "photo" }> | ({ kind: "photo"; photo: Image } & Framed);

export const toneOf = (scene: Ready, given: Partial<Tone> = {}): Tone => ({ ...DEFAULT_TONE, ...scene.tone, ...given });

export function checkCols(cols: number): number {
  if (!Number.isInteger(cols) || cols < COLS.min || cols > COLS.max) throw new Error(`cols must be a whole number from ${COLS.min} to ${COLS.max}, got ${cols}`);
  return cols;
}

export const colsOf = (scene: Ready, given: number | null = null): number => checkCols(given ?? scene.cols ?? COLS.initial);

export function draw(scene: Ready, given: number | null = null, tones: Partial<Tone> = {}): Picture {
  const cols = colsOf(scene, given);
  const tone = toneOf(scene, tones);
  if (scene.kind === "photo") return { kind: "blocks", blocks: photoBlocks(scene.photo, tone, cols, scene.aspect) };
  const grid = gridFor("glyphs", cols, scene.aspect);
  const framed = solidPoints(solidOf(scene.parts.map((p) => p.node)));
  const solid = solidOf([...scene.parts, ...scene.bleed].map((p) => p.node));
  const bounds = scene.bleed.length ? boxAround([...framed, ...solidPoints(solid)]) : boxAround(framed);
  const field = march(solid, frameAround(boxAround(framed), grid, framed, bounds), toned(lighting(scene.light), tone), grid);
  return { kind: "glyphs", modes: glyphsOf(field, tone, scene.edges, lighting(scene.light).ramp) };
}
