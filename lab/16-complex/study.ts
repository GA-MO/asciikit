import type { Art } from "../core/art.ts";
import type { Field } from "../core/field.ts";
import { gridFor } from "../core/frame.ts";
import { hybridMatcher } from "../02-shape/method.ts";
import { RUNGS, TEXT_RUNGS, ladder, letters, logo, materials, stillLife } from "./sets.ts";
import { makeRenderer, type World } from "./world.ts";

export const WIDTHS = [64, 120] as const;
export type Width = (typeof WIDTHS)[number];

type Base = { id: string; title: string; world: () => World | Promise<World> };
export type Job = (Base & { kind: "show" }) | (Base & { kind: "ladder"; n: number }) | (Base & { kind: "text"; text: string });

export const JOBS: Job[] = [
  { kind: "show", id: "still-life", title: "Still life: glass bottle, bowl of fruit, pear, glossy cube and ring", world: stillLife },
  { kind: "show", id: "materials", title: "Matte, glossy, glass", world: materials },
  { kind: "show", id: "logo", title: "Fictional logo, extruded and glossy", world: logo },
  { kind: "show", id: "letters", title: "3D letters on the floor", world: () => letters("SHADOW", undefined, true) },
  ...RUNGS.map((n): Job => ({ kind: "ladder", id: `ladder-${n}`, title: `${n} object${n > 1 ? "s" : ""}`, n, world: () => ladder(n) })),
  ...TEXT_RUNGS.map((text): Job => ({ kind: "text", id: `text-${text.length}`, title: `${text.length} characters`, text, world: () => letters(text) })),
];

export const jobById = (id: string) => {
  const j = JOBS.find((x) => x.id === id);
  if (!j) throw new Error(`unknown job "${id}". Jobs: ${JOBS.map((x) => x.id).join(", ")}`);
  return j;
};

export type Rendered = { field: Field; art: Art; renderMs: number; mapMs: number; things: number };

export async function render(job: Job, cols: Width): Promise<Rendered> {
  const world = await job.world();
  const draw = makeRenderer(world);
  const map = await hybridMatcher();
  const t0 = performance.now();
  const field = draw(gridFor("spaced", cols));
  const t1 = performance.now();
  const art = map(field);
  return { field, art, renderMs: t1 - t0, mapMs: performance.now() - t1, things: world.things.length };
}
