import { lighting } from "./lights.ts";
import { photoBlocks, type Blocks } from "./photo.ts";
import { frameAround, gridFor, march, solidExtent } from "./raymarch.ts";
import type { Image, Parsed } from "./scene.ts";
import { solidOf } from "./solid.ts";
import { DEFAULT_TONE, glyphsOf, toned, type Glyphs, type Mode, type Tone } from "./tone.ts";

export type Picture = { kind: "glyphs"; modes: Record<Mode, Glyphs> } | { kind: "blocks"; blocks: Blocks };

export type Ready = Exclude<Parsed, { kind: "photo" }> | { kind: "photo"; photo: Image; tone: Partial<Tone> };

export const toneOf = (scene: Ready, given: Partial<Tone> = {}): Tone => ({ ...DEFAULT_TONE, ...scene.tone, ...given });

export const COLS = { min: 16, max: 320, initial: 64 };

export function checkCols(cols: number): number {
  if (!Number.isInteger(cols) || cols < COLS.min || cols > COLS.max) throw new Error(`cols must be a whole number from ${COLS.min} to ${COLS.max}, got ${cols}`);
  return cols;
}

export function draw(scene: Ready, cols: number = COLS.initial, given: Partial<Tone> = {}): Picture {
  checkCols(cols);
  const tone = toneOf(scene, given);
  if (scene.kind === "photo") return { kind: "blocks", blocks: photoBlocks(scene.photo, tone, cols) };
  const grid = gridFor("glyphs", cols);
  const solid = solidOf(scene.parts.map((p) => p.node));
  const field = march(solid, frameAround(solidExtent(solid), grid), toned(lighting(scene.light), tone), grid);
  return { kind: "glyphs", modes: glyphsOf(field, tone, scene.edges) };
}
