import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { SCENES, sceneById, type Scene } from "../scenes.ts";
import { artPage, toText, type Art } from "./art.ts";

export type Timed = "mapper" | "field" | "render" | "typed";
export type Variant = { id: string; label: string; render: (scene: Scene) => Promise<Art>; animate?: (scene: Scene) => Promise<Art[]>; timed?: Timed };
export type Method = { id: string; title: string; timed: Timed; variants: Variant[]; verdict?: string };

export const WARMUPS = 2, RUNS = 7;

export async function timeRender(variant: Pick<Variant, "render">, scene: Scene, runs = RUNS): Promise<{ art: Art; ms: number; min: number; max: number }> {
  let art = await variant.render(scene);
  for (let i = 1; i < WARMUPS; i++) art = await variant.render(scene);
  const times: number[] = [];
  for (let i = 0; i < runs; i++) {
    Bun.gc(true);
    const t0 = performance.now();
    art = await variant.render(scene);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return { art, ms: times[Math.floor(times.length / 2)] ?? 0, min: times[0] ?? 0, max: times[times.length - 1] ?? 0 };
}

export type Timings = Record<string, Record<string, number>>;
export type Measured = { median: Timings; min: Timings; max: Timings };

export async function timeAll(variants: Pick<Variant, "id" | "render">[]): Promise<Measured> {
  const out: Measured = { median: {}, min: {}, max: {} };
  for (const v of variants) {
    out.median[v.id] = {};
    out.min[v.id] = {};
    out.max[v.id] = {};
    for (const scene of SCENES) {
      const t = await timeRender(v, scene);
      out.median[v.id]![scene.id] = +t.ms.toFixed(2);
      out.min[v.id]![scene.id] = +t.min.toFixed(2);
      out.max[v.id]![scene.id] = +t.max.toFixed(2);
    }
  }
  return out;
}

export function parseMeasured(text: string, ids: string[], source: string): Measured {
  const raw: unknown = JSON.parse(text);
  const part = (key: string) => parseTimings(typeof raw === "object" && raw !== null ? new Map(Object.entries(raw)).get(key) : undefined, ids, `${source} ${key}`);
  return { median: part("median"), min: part("min"), max: part("max") };
}

function parseTimings(raw: unknown, ids: string[], source: string): Timings {
  const out: Timings = {};
  for (const id of ids) {
    const row: unknown = typeof raw === "object" && raw !== null ? new Map(Object.entries(raw)).get(id) : undefined;
    if (typeof row !== "object" || row === null) throw new Error(`${source} printed no timings for ${id}`);
    const cells = new Map(Object.entries(row));
    out[id] = {};
    for (const scene of SCENES) {
      const ms = cells.get(scene.id);
      if (typeof ms !== "number" || !Number.isFinite(ms) || ms < 0) throw new Error(`${source} printed a bad timing for ${id} on ${scene.id}`);
      out[id]![scene.id] = ms;
    }
  }
  return out;
}

export async function runCli(method: Method, dir: string) {
  if (process.argv[2] === "--timings") {
    console.log(JSON.stringify(await timeAll(method.variants)));
    return;
  }
  const [sceneArg = "torus", variantArg] = process.argv.slice(2);
  const scenes = sceneArg === "all" ? SCENES : [sceneById(sceneArg)];
  const variants = variantArg ? method.variants.filter((v) => v.id === variantArg) : method.variants;
  if (variants.length === 0) throw new Error(`unknown variant "${variantArg}". Variants: ${method.variants.map((v) => v.id).join(", ")}`);
  mkdirSync(join(dir, "out"), { recursive: true });
  for (const scene of scenes)
    for (const v of variants) {
      const { art, ms } = await timeRender(v, scene);
      await Bun.write(join(dir, "out", `${v.id}-${scene.id}.txt`), toText(art));
      await Bun.write(join(dir, "out", `${v.id}-${scene.id}.html`), artPage(art, `${method.title} · ${v.label} · ${scene.title}`));
      console.log(`${method.id} ${v.id} ${scene.id} ${art.cols}x${art.rows} median ${ms.toFixed(1)} ms (${RUNS} runs after ${WARMUPS} warm-ups)`);
    }
}
