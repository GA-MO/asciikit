import { lighting } from "./lights.ts";
import { photoBlocks, type Blocks } from "./photo.ts";
import { frameAround, gridFor, march, solidPoints } from "./raymarch.ts";
import { COLS, type Framed, type Image, type Node, type Parsed } from "./scene.ts";
import { boxAround, emitOnly, solidOf, withoutEmit, withoutGlass, withoutGround } from "./solid.ts";
import { DEFAULT_TONE, blocksOf, glyphsOf, toned, type Glyphs, type Mode, type Tone } from "./tone.ts";

export type Picture = { kind: "glyphs"; modes: Record<Mode, Glyphs> } | { kind: "blocks"; blocks: Blocks };

export type Ready = Exclude<Parsed, { kind: "photo" }> | ({ kind: "photo"; photo: Image } & Framed);

export const toneOf = (scene: Ready, given: Partial<Tone> = {}): Tone => ({ ...DEFAULT_TONE, ...scene.tone, ...given });

export function checkCols(cols: number): number {
  if (!Number.isInteger(cols) || cols < COLS.min || cols > COLS.max) throw new Error(`cols must be a whole number from ${COLS.min} to ${COLS.max}, got ${cols}`);
  return cols;
}

export const colsOf = (scene: Ready, given: number | null = null): number => checkCols(given ?? scene.cols ?? COLS.initial);

type Solidish = Exclude<Ready, { kind: "photo" }>;

function prepare(scene: Solidish) {
  const nodes = [...scene.parts, ...scene.bleed].map((p) => p.node);
  const subject = scene.parts.map((p) => withoutGround(p.node));
  const kept = subject.filter((n): n is Node => n !== null);
  if (kept.length === 0) throw new Error("scene: the parts hold only ground(); add the subject that stands on it");
  const framed = solidPoints(solidOf(kept));
  const surfaces = nodes.map(withoutEmit).filter((n): n is Node => n !== null);
  const glowing = nodes.map(emitOnly).filter((n): n is Node => n !== null);
  const solid = surfaces.length ? solidOf(surfaces) : null;
  const emitters = glowing.length ? solidOf(glowing) : null;
  const runsOff = scene.bleed.length > 0 || subject.some((n, i) => n !== scene.parts[i]!.node);
  const reach = runsOff ? [...framed, ...solidPoints(solidOf(nodes))] : framed;
  const blockers = surfaces.map(withoutGlass).filter((n): n is Node => n !== null);
  const opaque = blockers.length === surfaces.length && blockers.every((n, i) => n === surfaces[i]) ? solid : blockers.length ? solidOf(blockers) : null;
  return { scene, solid, opaque, emitters, framed, reach };
}

function drawSolids(scenes: Solidish[], given: number | null, tones: Partial<Tone>): Picture[] {
  const first = scenes[0];
  if (!first) throw new Error("animate: no frames to draw");
  const cols = colsOf(first, given), grid = gridFor(first.look, cols, first.aspect);
  const ready = scenes.map(prepare);
  const framed = ready.flatMap((r) => r.framed);
  const frame = frameAround(boxAround(framed), grid, framed, boxAround(ready.flatMap((r) => r.reach)), first.fov);
  return ready.map(({ scene, solid, opaque, emitters }): Picture => {
    const tone = toneOf(scene, tones), light = lighting(scene.light);
    const field = march(solid, frame, toned(light, tone), grid, opaque, emitters);
    if (scene.look === "blocks") return { kind: "blocks", blocks: blocksOf(field, tone) };
    return { kind: "glyphs", modes: glyphsOf(field, tone, scene.edges, light.ramp) };
  });
}

export function draw(scene: Ready, given: number | null = null, tones: Partial<Tone> = {}): Picture {
  if (scene.kind === "photo") {
    const cols = colsOf(scene, given);
    return { kind: "blocks", blocks: photoBlocks(scene.photo, toneOf(scene, tones), cols, scene.aspect) };
  }
  const [picture] = drawSolids([scene], given, tones);
  if (!picture) throw new Error("draw: nothing drawn");
  return picture;
}

export function animate(frames: Ready[], given: number | null = null, tones: Partial<Tone> = {}): Picture[] {
  const solids = frames.filter((f): f is Solidish => f.kind !== "photo");
  if (solids.length !== frames.length) throw new Error("animate: a photo cannot change over time");
  return drawSolids(solids, given, tones);
}
