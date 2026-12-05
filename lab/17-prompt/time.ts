import { loadavg } from "node:os";
import { join } from "node:path";
import { RUNS, WARMUPS } from "../core/method.ts";
import { machineName } from "../core/platform.ts";
import { drawScene, loadSceneFile } from "./draw.ts";

const file = process.argv[2] ?? join(import.meta.dir, "scenes", "example.ts");
const cols = Number(process.argv[3] ?? 64);
const loadBefore = loadavg().map((x) => +x.toFixed(2));
const t0 = performance.now();
const { scene } = await loadSceneFile(file);
const first = await drawScene(scene, cols);
const firstMs = performance.now() - t0;
for (let i = 1; i < WARMUPS; i++) await drawScene(scene, cols);
const runs: number[][] = [];
for (let i = 0; i < RUNS; i++) {
  Bun.gc(true);
  const t = performance.now();
  const { ms } = await drawScene(scene, cols);
  runs.push([performance.now() - t, ms.prepare, ms.field, ms.mapper]);
}
const stat = (k: number) => {
  const xs = runs.map((r) => r[k]!).sort((a, b) => a - b);
  return { best: +xs[0]!.toFixed(1), median: +xs[Math.floor(xs.length / 2)]!.toFixed(1), worst: +xs[xs.length - 1]!.toFixed(1) };
};
console.log(JSON.stringify({ file, cols, grid: `${first.art.cols}x${first.art.rows}`, firstRunMs: Math.round(firstMs), warmups: WARMUPS, runs: RUNS, totalMs: stat(0), prepareMs: stat(1), raymarchMs: stat(2), mapperMs: stat(3), loadavgBefore: loadBefore, loadavgAfter: loadavg().map((x) => +x.toFixed(2)), machine: machineName() }, null, 1));
