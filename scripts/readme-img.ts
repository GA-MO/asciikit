import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { animate, draw } from "../skill/lib/draw.ts";
import { toPng } from "../skill/lib/export.ts";
import { loadScene } from "../skill/scripts/load.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "docs", "img");
const STILLS = [
  join(root, "skill", "examples", "steel-ship.ts"),
  join(root, "skill", "examples", "fox.ts"),
  join(root, "skill", "examples", "dagger.ts"),
  join(root, "site", "gallery", "scenes", "owl.ts"),
  join(root, "site", "gallery", "scenes", "elephant.ts"),
];
const MORPH = join(root, "skill", "examples", "morph.ts"), STEPS = [0, 0.25, 0.5, 0.75];
const LIGHTS = join(root, "site", "light", "scenes");

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

function write(name: string, png: Uint8Array) {
  const file = join(out, `${name}.png`);
  writeFileSync(file, png);
  console.log(`${name}.png ${(statSync(file).size / 1024).toFixed(0)} KB`);
}

for (const file of [...STILLS, ...readdirSync(LIGHTS).filter((f) => f.endsWith(".ts")).map((f) => join(LIGHTS, f))]) {
  const { name, scene } = await loadScene(file);
  write(file.startsWith(LIGHTS) ? `light-${name}` : name, toPng(draw(scene), "dark"));
}

const { timeline } = await loadScene(MORPH);
if (!timeline) throw new Error("morph.ts must export a scene that changes over time");
animate(STEPS.map(timeline)).forEach((p, i) => write(`morph-${i}`, toPng(p, "dark")));
