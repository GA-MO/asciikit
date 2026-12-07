import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, ".."), skill = join(root, "skill");

export const BUILDS = [
  { entry: join(skill, "web", "ascii-art.ts"), out: join(skill, "web", "ascii-art.js"), target: "browser", banner: "" },
  { entry: join(skill, "scripts", "play.ts"), out: join(skill, "bin", "asciikit.mjs"), target: "node", banner: "#!/usr/bin/env node\n" },
] as const;

export async function build(entry: string, target: "browser" | "node", banner: string): Promise<string> {
  const res = await Bun.build({ entrypoints: [entry], target, format: "esm", minify: false });
  const [art] = res.outputs;
  if (!res.success || !art) throw new Error(`build ${entry} failed: ${res.logs.map(String).join("\n")}`);
  return `${banner}${await art.text()}`;
}

if (import.meta.main) {
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const b of BUILDS) {
    const text = await build(b.entry, b.target, b.banner);
    if (check) {
      let now = "";
      try {
        now = readFileSync(b.out, "utf8");
      } catch {}
      if (now !== text) {
        stale++;
        console.error(`${b.out} is out of date; run bun scripts/build.ts`);
      }
    } else {
      writeFileSync(b.out, text, { mode: b.banner ? 0o755 : 0o644 });
      console.log(`${b.out}: ${text.length} bytes`);
    }
  }
  process.exitCode = stale ? 1 : 0;
}
