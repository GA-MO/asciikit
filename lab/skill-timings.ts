import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { cpus, loadavg, platform, arch } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SKILL = join(import.meta.dir, "..", "skill");
const RUNS = 5;

const probe = `
import { readdirSync } from "node:fs";
import { join } from "node:path";
const SKILL = ${JSON.stringify(SKILL)};
const { draw } = await import(${JSON.stringify(pathToFileURL(join(SKILL, "lib", "draw.ts")).href)});
const { spin } = await import(${JSON.stringify(pathToFileURL(join(SKILL, "lib", "motion.ts")).href)});
const { loadScene } = await import(${JSON.stringify(pathToFileURL(join(SKILL, "scripts", "load.ts")).href)});
const out = {};
for (const f of readdirSync(join(SKILL, "examples")).filter((n) => n.endsWith(".ts")).sort()) {
  const { name, scene } = await loadScene(join(SKILL, "examples", f));
  draw(scene);
  const still = [];
  for (let i = 0; i < ${RUNS}; i++) { const t = performance.now(); draw(scene); still.push(performance.now() - t); }
  let motion = null;
  if (scene.kind === "solid") { const t = performance.now(); spin(scene, 24); motion = performance.now() - t; }
  out[name] = { still: Math.min(...still), motion };
}
console.log(JSON.stringify(out));`;

function measure(runtime: "node" | "bun"): Record<string, { still: number; motion: number | null }> {
  const res = spawnSync(runtime, ["--input-type=module", "-e", probe].filter((a) => runtime === "node" || a !== "--input-type=module"), { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  if (res.status !== 0) throw new Error(`${runtime} failed: ${res.stderr}`);
  const parsed: unknown = JSON.parse(res.stdout.trim().split("\n").at(-1) ?? "{}");
  if (typeof parsed !== "object" || parsed === null) throw new Error(`${runtime} printed no timings`);
  const out: Record<string, { still: number; motion: number | null }> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (typeof v !== "object" || v === null || !("still" in v) || typeof v.still !== "number") throw new Error(`${runtime}: bad timing for ${k}`);
    out[k] = { still: v.still, motion: "motion" in v && typeof v.motion === "number" ? v.motion : null };
  }
  return out;
}

const before = loadavg();
const node = measure("node"), bun = measure("bun");
const after = loadavg();
const versions = spawnSync("node", ["--version"], { encoding: "utf8" }).stdout.trim();
const fmt = (ms: number | null) => (ms === null ? "n/a" : ms < 10 ? ms.toFixed(1) : String(Math.round(ms)));
console.log("| example | still, Node (ms) | still, Bun (ms) | 24 motion frames, Node (ms) | 24 motion frames, Bun (ms) |\n|---|---:|---:|---:|---:|");
for (const name of readdirSync(join(SKILL, "examples")).filter((n) => n.endsWith(".ts")).map((n) => n.replace(/\.ts$/, "")).sort())
  console.log(`| ${name} | ${fmt(node[name]?.still ?? null)} | ${fmt(bun[name]?.still ?? null)} | ${fmt(node[name]?.motion ?? null)} | ${fmt(bun[name]?.motion ?? null)} |`);
console.log(`\n${cpus()[0]?.model ?? "unknown CPU"} (${platform()} ${arch()}), Node ${versions}, Bun ${Bun.version}. Load average (1 min) ${before[0]?.toFixed(2)} before, ${after[0]?.toFixed(2)} after.`);
