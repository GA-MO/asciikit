import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lighting } from "../skill/lib/lights.ts";
import { encodePng } from "../skill/lib/png.ts";
import { SURFACE, frameAround, march, solidPoints } from "../skill/lib/raymarch.ts";
import { boxAround, solidOf, withoutGround } from "../skill/lib/solid.ts";
import { DEFAULT_TONE, toned } from "../skill/lib/tone.ts";
import { loadScene } from "../skill/scripts/load.ts";
import { COMBOS, DIALS } from "./scenes/dials.ts";
import { GRID } from "./scenes/orrery.ts";

const SITE = import.meta.dir, SKILL = join(SITE, "..", "skill"), ART = join(SITE, "art"), RENDER = join(SKILL, "scripts", "render.ts");

type Job = { name: string; file: string; frames?: number; formats?: string };

const JOBS: Job[] = [
  { name: "hand", file: join(SKILL, "examples", "hand.ts"), frames: 48 },
  { name: "orrery", file: join(SITE, "scenes", "orrery.ts"), frames: GRID.cols * GRID.rows },
  { name: "horse", file: join(SKILL, "examples", "horse.ts"), frames: 16 },
  { name: "type", file: join(SITE, "scenes", "type.ts"), frames: 36 },
  { name: "photo", file: join(SITE, "scenes", "photo.ts") },
  { name: "dials", file: join(SITE, "scenes", "dials.ts"), frames: COMBOS },
  { name: "dagger", file: join(SKILL, "examples", "dagger.ts"), formats: "txt,ansi,svg,png,json" },
];

function run(args: string[]): Promise<void> {
  return new Promise((done, failed) => {
    const child = spawn(process.execPath, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d: Buffer) => (err += d.toString()));
    child.on("close", (code) => (code === 0 ? done() : failed(new Error(`${args.join(" ")} failed: ${err}`))));
  });
}

async function photoSource(out: string) {
  const { scene: parsed } = await loadScene(join(SITE, "scenes", "cairn.ts"));
  if (parsed.kind !== "solid") throw new Error("cairn.ts must be a solid scene");
  const width = 720, height = 900, grid = { cols: width / 3, rows: height / 3, sx: 3, sy: 3 };
  const solid = solidOf(parsed.parts.map((p) => p.node)), subject = solidOf(parsed.parts.flatMap((p) => withoutGround(p.node) ?? []));
  const points = solidPoints(subject), frame = frameAround(boxAround(points), grid, points, boxAround(points), parsed.fov);
  const field = march(solid, frame, toned(lighting(parsed.light), { ...DEFAULT_TONE, ...parsed.tone }), grid);
  const data = new Uint8Array(field.w * field.h * 4);
  for (let i = 0; i < field.w * field.h; i++) {
    const floor = field.surface[i] === SURFACE.ground || field.cover[i]! === 0;
    const v = floor ? Math.round(236 * (1 - 0.55 * field.shade[i]!)) : Math.round(255 * Math.min(1, 0.06 + Math.pow(Math.max(0, field.lum[i]!), 0.8) * 0.94));
    data.set([v, v, v, 255], i * 4);
  }
  writeFileSync(out, encodePng({ width: field.w, height: field.h, data }));
}

async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  }));
}

if (import.meta.main) {
  const only = process.argv.slice(2);
  const started = performance.now();
  if (only.length === 0) rmSync(ART, { recursive: true, force: true });
  mkdirSync(ART, { recursive: true });
  if (only.length === 0 || only.includes("photo")) await photoSource(join(ART, "photo-source.png"));
  const jobs = JOBS.filter((j) => only.length === 0 || only.includes(j.name));
  await pool(jobs, 3, async (j) => {
    const args = [RENDER, j.file, "--formats", j.formats ?? "json", "--bg", "auto", "--out", ART];
    await run(j.frames ? [...args, "--motion", "--frames", String(j.frames)] : args);
    console.log(`${j.name}: ${(statSync(join(ART, `${j.file.split(/[\\/]/).pop()!.replace(/\.ts$/, "")}.json`)).size / 1024).toFixed(0)} KB`);
  });
  for (const f of readdirSync(ART)) if (f.endsWith("-motion.html")) rmSync(join(ART, f));
  const prompts: Record<string, string> = {};
  for (const j of JOBS) prompts[j.name] = (await loadScene(j.file)).prompt;
  writeFileSync(join(ART, "site.json"), JSON.stringify({ prompts, orrery: GRID, dials: DIALS }, null, 1));
  console.log(`built in ${((performance.now() - started) / 1000).toFixed(0)} s`);
}
