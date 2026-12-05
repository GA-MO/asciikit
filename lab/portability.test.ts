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

const files = [...sources(join(ROOT, "lab")), ...sources(join(ROOT, "skill"))];

describe("lab and skill run on Windows, macOS and Linux", () => {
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
