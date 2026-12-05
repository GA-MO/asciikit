import { lighting } from "./lights.ts";
import { photoBlocks, type Blocks } from "./photo.ts";
import { frameAround, gridFor, march, solidPoints } from "./raymarch.ts";
import { COLS, type Framed, type Image, type Node, type Parsed } from "./scene.ts";
import { boxAround, solidOf, withoutGlass, withoutGround } from "./solid.ts";
import { DEFAULT_TONE, blocksOf, glyphsOf, toned, type Glyphs, type Mode, type Tone } from "./tone.ts";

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
  const grid = gridFor(scene.look, cols, scene.aspect);
  const nodes = [...scene.parts, ...scene.bleed].map((p) => p.node);
  const subject = scene.parts.map((p) => withoutGround(p.node));
  const kept = subject.filter((n): n is Node => n !== null);
  if (kept.length === 0) throw new Error("scene: the parts hold only ground(); add the subject that stands on it");
  const framed = solidPoints(solidOf(kept));
  const solid = solidOf(nodes);
  const runsOff = scene.bleed.length > 0 || subject.some((n, i) => n !== scene.parts[i]!.node);
  const bounds = runsOff ? boxAround([...framed, ...solidPoints(solid)]) : boxAround(framed);
  const blockers = nodes.map(withoutGlass).filter((n): n is Node => n !== null);
  const opaque = blockers.length === nodes.length && blockers.every((n, i) => n === nodes[i]) ? solid : blockers.length ? solidOf(blockers) : null;
  const field = march(solid, frameAround(boxAround(framed), grid, framed, bounds, scene.fov), toned(lighting(scene.light), tone), grid, opaque);
  if (scene.look === "blocks") return { kind: "blocks", blocks: blocksOf(field, tone) };
  return { kind: "glyphs", modes: glyphsOf(field, tone, scene.edges, lighting(scene.light).ramp) };
}
