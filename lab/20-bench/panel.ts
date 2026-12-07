import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const DIR = import.meta.dir, SKILL = join(DIR, "..", "..", "skill");

export type Grade = { scene: string; accept: string; answers: string[] };
export type Panel = { name: string; date: string; judges: string; question: string; pictures: Grade[] };

export const QUESTION = "Open the one image named in this message with the Read tool and open nothing else. In one short line, say what the picture shows: name the subject and what it is doing, as you would to someone who cannot see it. Answer with that line only.";

export const correct = (g: Grade) => g.answers.filter((a) => new RegExp(g.accept, "i").test(a)).length;

export function readPanels(): Panel[] {
  const raw: unknown = JSON.parse(readFileSync(join(DIR, "naming.json"), "utf8"));
  if (!Array.isArray(raw)) throw new Error("naming.json must be a list of panels");
  return raw.map((p, i) => {
    if (typeof p !== "object" || p === null || !("pictures" in p) || !Array.isArray(p.pictures)) throw new Error(`naming.json[${i}] has no pictures`);
    const name = "name" in p && typeof p.name === "string" ? p.name : `panel ${i}`;
    const pictures = p.pictures.map((g: unknown, k: number): Grade => {
      if (typeof g !== "object" || g === null || !("scene" in g) || !("accept" in g) || !("answers" in g)) throw new Error(`${name} picture ${k} needs scene, accept and answers`);
      const { scene, accept, answers } = g;
      if (typeof scene !== "string" || typeof accept !== "string" || !Array.isArray(answers) || !answers.every((a) => typeof a === "string")) throw new Error(`${name} picture ${k} is malformed`);
      return { scene, accept, answers: answers.map(String) };
    });
    return { name, date: "date" in p && typeof p.date === "string" ? p.date : "", judges: "judges" in p && typeof p.judges === "string" ? p.judges : "", question: QUESTION, pictures };
  });
}

function step(args: string[], what: string) {
  const r = spawnSync(process.execPath, args, { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`${what} failed: ${r.stderr || r.stdout}`);
}

if (import.meta.main) {
  const [seedArg, ...scenes] = process.argv.slice(2);
  const seed = Number(seedArg);
  if (!Number.isInteger(seed) || scenes.length === 0) throw new Error("usage: bun lab/20-bench/panel.ts <seed> <scene.ts> [more ...]: renders each at 120 columns with skill/scripts/render.ts, screenshots it dark, and writes out/panel-<seed>/<id>.png with key.json");
  const out = join(DIR, "out", `panel-${seed}`), work = join(out, "work");
  mkdirSync(work, { recursive: true });
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const key: Record<string, string> = {};
  for (const file of scenes.map((f) => resolve(f))) {
    const name = basename(file, ".ts");
    step([join(SKILL, "scripts", "render.ts"), file, "--cols", "120", "--formats", "html", "--out", work], `render ${name}`);
    step([join(SKILL, "scripts", "screenshot.ts"), join(work, `${name}.html`), "--scheme", "dark"], `screenshot ${name}`);
    const id = `p${Math.floor(rand() * 1e6).toString(36).padStart(4, "0")}`;
    copyFileSync(join(work, `${name}-shot.png`), join(out, `${id}.png`));
    key[id] = file;
    console.log(`${id}.png <- ${file}`);
  }
  writeFileSync(join(out, "key.json"), JSON.stringify(key, null, 1));
}
