import { spawnSync } from "node:child_process";
import { statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(process.argv[2] ?? join(root, "asciikit.zip"));

function git(args: string[]): string {
  const r = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr.trim()}`);
  return r.stdout;
}

const files = git(["ls-tree", "-r", "--name-only", "HEAD:skill"]).split("\n").filter((f) => f !== "");
if (!files.includes("SKILL.md")) throw new Error("the committed skill/ folder has no SKILL.md");
git(["archive", "--format=zip", "--prefix=asciikit/", "-o", out, "HEAD:skill"]);
console.log(`${out}: ${files.length} files under asciikit/, ${statSync(out).size} bytes`);
