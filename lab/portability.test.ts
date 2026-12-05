import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..");
const SKIP = new Set(["v0-prototype", "node_modules", "out"]);

function sources(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(ts|js|mjs)$/.test(name) && p !== import.meta.path ? [p] : [];
  });
}

const RULES: { name: string; re: RegExp; macOnly: boolean }[] = [
  { name: "sips (macOS image tool)", re: /\bsips\b/, macOnly: false },
  { name: "sysctl (unix only)", re: /\bsysctl\b/, macOnly: false },
  { name: "Bun.$ shell (runs unix commands)", re: /Bun\.\$/, macOnly: false },
  { name: "hard-coded /Applications path", re: /["'`]\/Applications\//, macOnly: false },
  { name: "unix shell command in a string", re: /["'`](?:rm -rf|cp -r|ls -l|which |open |pbcopy)/, macOnly: false },
  { name: "path joined with a slash in a template", re: /\$\{[^}]*(?:dir|DIR|OUT|path|file|root|ROOT)[^}]*\}\/[\w$]/, macOnly: false },
  { name: "swiftc or Vision binary", re: /\bswiftc\b/, macOnly: true },
];

const files = [...sources(join(ROOT, "lab")), ...sources(join(ROOT, "skill")), ...sources(join(ROOT, "site"))];

describe("lab, skill and site run on Windows, macOS and Linux", () => {
  test("there are files to check", () => expect(files.length).toBeGreaterThan(20));
  for (const rule of RULES)
    test(`no ${rule.name}${rule.macOnly ? " outside a darwin guard" : ""}`, () => {
      const hits = files.flatMap((f) => {
        const text = readFileSync(f, "utf8");
        if (!rule.re.test(text)) return [];
        if (rule.macOnly && (/[!=]==\s*"darwin"/.test(text) || f.endsWith(".test.ts"))) return [];
        return [relative(ROOT, f)];
      });
      expect(hits).toEqual([]);
    });
});

const SKILL_RULES: { name: string; re: RegExp }[] = [
  { name: "Bun API (the skill runs on Node too)", re: /\bBun\./ },
  { name: "import.meta.dir or import.meta.path (Bun only)", re: /import\.meta\.(?:dir|path)\b/ },
  { name: "bun: import", re: /from\s+["']bun:/ },
  { name: "enum (Node's type stripping cannot run it)", re: /^\s*(?:export\s+)?(?:const\s+)?enum\s/m },
  { name: "namespace (Node's type stripping cannot run it)", re: /^\s*(?:export\s+)?namespace\s/m },
  { name: "parameter property (Node's type stripping cannot run it)", re: /constructor\s*\([^)]*\b(?:public|private|protected|readonly)\s/ },
  { name: "relative import without the .ts extension", re: /from\s+["']\.{1,2}\/[^"']*(?<!\.ts)["']/ },
];

const skillRuntime = sources(join(ROOT, "skill")).filter((f) => !f.endsWith(".test.ts"));

describe("skill runs on Node 22.18+ and Bun", () => {
  test("there are skill files to check", () => expect(skillRuntime.length).toBeGreaterThan(10));
  for (const rule of SKILL_RULES)
    test(`no ${rule.name}`, () => expect(skillRuntime.filter((f) => rule.re.test(readFileSync(f, "utf8"))).map((f) => relative(ROOT, f))).toEqual([]));
  test("the skill imports nothing from lab/", () => expect(sources(join(ROOT, "skill")).filter((f) => /from\s+["'][^"']*\/lab\//.test(readFileSync(f, "utf8"))).map((f) => relative(ROOT, f))).toEqual([]));
});
