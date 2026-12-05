import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { hybridMatcher } from "../02-shape/method.ts";
import { canonicalField } from "../canonical.ts";
import { toText } from "../core/art.ts";
import { gridFor } from "../core/frame.ts";
import { sceneById } from "../scenes.ts";

const scene = process.argv[2] ?? "torus";
const cols = Number(process.argv[3] ?? "64");
const gpuFile = process.argv[4];
const art = (await hybridMatcher())(await canonicalField(sceneById(scene), gridFor("spaced", cols)));
const cpu = toText(art);
const out = join(import.meta.dir, "out");
mkdirSync(out, { recursive: true });
await Bun.write(join(out, `cpu-${scene}-${cols}.txt`), cpu);
if (gpuFile) {
  const gpu = await Bun.file(gpuFile).text();
  const a = cpu.split("\n"), b = gpu.split("\n");
  let same = 0, total = 0, inkCpu = 0, inkGpu = 0, both = 0;
  for (let r = 0; r < art.rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = a[r]?.[c] ?? " ", y = b[r]?.[c] ?? " ";
      if (x === " " && y === " ") continue;
      total++;
      if (x === y) same++;
      if (x !== " ") inkCpu++;
      if (y !== " ") inkGpu++;
      if (x !== " " && y !== " ") both++;
    }
  console.log(JSON.stringify({ scene, cols, inkedCells: total, sameChar: +(same / total).toFixed(3), cpuInk: inkCpu, gpuInk: inkGpu, overlap: +(both / Math.max(inkCpu, inkGpu)).toFixed(3) }));
} else console.log(cpu);
