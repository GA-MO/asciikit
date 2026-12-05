import { loadavg } from "node:os";
import { baton } from "../14-webgl/baton.ts";
import { fieldOf } from "../13-hillclimb/render.ts";
import type { Params } from "../13-hillclimb/params.ts";
import { sceneById, type SceneId } from "../scenes.ts";
import { isGlSceneId } from "../14-webgl/gl-scenes.ts";
import { ANIMS, orbitAt, pathAt, pointerLight, type Vec3 } from "./anims.ts";
import { cellsOf, lightParams, mapCells } from "./map.ts";
import { rigOf } from "./rig.ts";
import { SPACE, serve } from "./serve.ts";
import { DEFAULT_TONE, type Mode } from "./spec.ts";

export const MOVING = ["orbit", "follow"] as const;
export type Moving = (typeof MOVING)[number];
export type Jumps = { frames: number; median: number; p95: number; max: number; spikes: number };

export function lightPath(anim: Moving, base: Vec3, fps: number): Vec3[] {
  const count = Math.round(ANIMS[anim].seconds * fps);
  if (anim === "orbit") return Array.from({ length: count }, (_, i) => orbitAt(i / fps, base).at);
  const k = 1 - Math.exp(-7 / fps);
  let at = base;
  const step = (i: number) => {
    const [x, y] = pathAt(i / fps);
    const aim = pointerLight(x, y);
    at = [at[0] + (aim[0] - at[0]) * k, at[1] + (aim[1] - at[1]) * k, at[2] + (aim[2] - at[2]) * k];
    return at;
  };
  for (let i = 0; i < count; i++) step(i);
  return Array.from({ length: count }, (_, i) => step(i));
}

export function summarise(changed: number[]): Jumps {
  const sorted = [...changed].sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1] ?? 0;
  const spikes = changed.filter((d, i) => {
    const near = Math.max(changed[i - 1] ?? 0, changed[i + 1] ?? 0, 1);
    return d > 2.5 * near && d > 3 * median;
  }).length;
  return { frames: changed.length, median, p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0, max: sorted.at(-1) ?? 0, spikes };
}

export async function jumps(scene: SceneId, anim: Moving, params: Params, fps = 60): Promise<Record<Mode, Jumps>> {
  const s = sceneById(scene);
  const path = lightPath(anim, rigOf(params).at, fps);
  const key = (ch: string, fg: number) => `${ch}${Math.round(fg * 15)}`;
  const frames: Record<Mode, string[][]> = { dark: [], light: [] };
  for (const at of path) {
    const cells = cellsOf(await fieldOf(s, { ...params, light: at }), params.crease);
    for (const mode of ["dark", "light"] as const) frames[mode].push(mapCells(cells, mode).cells.map((c) => key(c.ch, c.fg)));
  }
  const diff = (a: string[], b: string[]) => a.reduce((n, x, i) => n + (x === b[i] ? 0 : 1), 0);
  const changes = (list: string[][]) => list.map((f, i) => diff(list[i === 0 ? list.length - 1 : i - 1]!, f));
  return { dark: summarise(changes(frames.dark)), light: summarise(changes(frames.light)) };
}

async function pageOrbit(scene: string, cols: number, fps: number): Promise<Record<Mode, Jumps>> {
  const server = serve(0);
  try {
    const raw = await baton(
      `const task = await taskSpace(${JSON.stringify(SPACE)});
const page = task.page("p1");
await page.emulate({ width: 1280, height: 860 });
await page.goto("http://127.0.0.1:${server.port}/19-tone/index.html?dpr=1&cols=${cols}&scene=${scene}&anim=orbit&bg=dark");
await page.waitForFunction(() => window.toneLab && window.toneLab.canvas()[0] > 300);
const out = await page.evaluate(([n, fps]) => {
  const res = { dark: [], light: [] };
  const diff = (a, b, ch) => { let k = 0; for (let i = 0; i < a.length; i += 4) if (a[i + ch] !== b[i + ch] || Math.abs(a[i + ch + 1] - b[i + ch + 1]) > 8) k++; return k; };
  const frames = Array.from({ length: n }, (_, i) => window.toneLab.readout(i / fps).slots.slice());
  frames.forEach((f, i) => { const p = frames[i === 0 ? n - 1 : i - 1]; res.dark.push(diff(p, f, 0)); res.light.push(diff(p, f, 2)); });
  return res;
}, [${Math.round(ANIMS.orbit.seconds * fps)}, ${fps}]);
console.log(JSON.stringify(out));
await task.finish({ keep: [] });`,
      300_000,
    );
    const fields = new Map(typeof raw === "object" && raw !== null ? Object.entries(raw) : []);
    const nums = (m: Mode) => {
      const v = fields.get(m);
      if (!Array.isArray(v)) throw new Error(`the page returned no ${m} cell changes`);
      return v.filter((x): x is number => typeof x === "number");
    };
    return { dark: summarise(nums("dark")), light: summarise(nums("light")) };
  } finally {
    server.stop(true);
  }
}

if (import.meta.main) {
  const page = process.argv.includes("--page");
  const [scene = "cube", cols = page ? "120" : "64", fps = page ? "60" : "30"] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!isGlSceneId(scene)) throw new Error(`scene must be one the page draws, got ${JSON.stringify(scene)}`);
  const n = Number(cols), r = Number(fps);
  if (!Number.isInteger(n) || n < 16 || n > 320) throw new Error(`cols must be a whole number from 16 to 320, got ${cols}`);
  if (!Number.isInteger(r) || r < 10 || r > 120) throw new Error(`fps must be a whole number from 10 to 120, got ${fps}`);
  const before = loadavg().map((x) => +x.toFixed(2));
  const out: Record<string, unknown> = { scene, cols: n, fps: r, loadavgBefore: before };
  if (page) out["pageOrbit"] = await pageOrbit(scene, n, r);
  else for (const anim of MOVING) out[anim] = await jumps(scene, anim, lightParams(DEFAULT_TONE, n, scene, "motion"), r);
  out["loadavgAfter"] = loadavg().map((x) => +x.toFixed(2));
  console.log(JSON.stringify(out, null, 1));
}
