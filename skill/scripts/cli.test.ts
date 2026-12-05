import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { parseOptions } from "./load.ts";

const SKILL = join(import.meta.dirname, "..");
const api = (dir: string) => JSON.stringify(relative(dir, join(SKILL, "lib", "scene.ts")).split("\\").join("/"));
const node = (args: string[]) => spawnSync("node", args, { cwd: SKILL, encoding: "utf8", timeout: 120_000 });

describe("render options", () => {
  test("defaults", () => expect(parseOptions(["a.ts"])).toMatchObject({ files: ["a.ts"], bg: "dark", cols: null, formats: ["txt", "ansi", "html", "svg", "png"], motion: false }));
  test("both flag forms", () => expect(parseOptions(["a.ts", "--cols=80", "--bg", "light"])).toMatchObject({ cols: 80, bg: "light" }));
  const bad: [string[], RegExp][] = [
    [[], /at least one scene file/],
    [["a.ts", "--cols", "64.5"], /--cols must be a whole number from 16 to 320/],
    [["a.ts", "--cols", "1e2"], /plain decimal number/],
    [["a.ts", "--cols", "0x40"], /plain decimal number/],
    [["a.ts", "--cols", "-64"], /--cols must be a whole number/],
    [["a.ts", "--cols", "99999999"], /--cols must be a whole number/],
    [["a.ts", "--exposure", "NaN"], /plain decimal number/],
    [["a.ts", "--exposure", "Infinity"], /plain decimal number/],
    [["a.ts", "--exposure", "4"], /--exposure must be from -3 to 3/],
    [["a.ts", "--key", "-1"], /--key must be from 0 to 4/],
    [["a.ts", "--bg", "black"], /--bg must be dark, light, auto/],
    [["a.ts", "--bg"], /--bg needs a value/],
    [["a.ts", "--bg", "--cols"], /--bg needs a value/],
    [["a.ts", "--bg="], /--bg needs a value/],
    [["a.ts", "--cols", "64", "--cols", "80"], /--cols is given twice/],
    [["a.ts", "--formats", "txt,gif"], /unknown "gif"/],
    [["a.ts", "--colour", "red"], /unknown option "--colour"/],
    [["a.ts", "--motion=yes"], /--motion takes no value/],
    [["a.ts", "--frames", "3"], /--frames must be a whole number from 4 to 120/],
  ];
  for (const [args, message] of bad) test(`refuses ${JSON.stringify(args)}`, () => expect(() => parseOptions(args)).toThrow(message));
  test("duplicate formats collapse", () => expect(parseOptions(["a.ts", "--formats", "TXT,txt , svg"]).formats).toEqual(["txt", "svg"]));
});

describe("the scripts run under Node's type stripping", () => {
  test("render.ts draws an example and writes every format for both backgrounds", () => {
    const out = mkdtempSync(join(tmpdir(), "asciikit-test-"));
    try {
      const res = node(["scripts/render.ts", "tests/scenes/sphere.ts", "--bg", "auto", "--out", out]);
      expect(res.stderr).toBe("");
      expect(res.status).toBe(0);
      expect(res.stdout).toContain("#");
      expect(readdirSync(out).sort()).toEqual(["sphere-dark.ansi.txt", "sphere-dark.png", "sphere-dark.txt", "sphere-light.ansi.txt", "sphere-light.png", "sphere-light.txt", "sphere.html", "sphere.svg"]);
      expect(readFileSync(join(out, "sphere-dark.txt"), "utf8")).toMatch(/[#*+=]/);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
  test("a scene with a mistake exits 1 and names it; a usage mistake exits 2", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "asciikit-test-")));
    try {
      const file = join(dir, "bad.ts");
      writeFileSync(file, `import { sphere } from ${api(dir)};\nexport const prompt = "x";\nexport const scene = { parts: [sphere(-1)] };\n`);
      const res = node(["scripts/render.ts", file, "--out", dir]);
      expect(res.status).toBe(1);
      expect(res.stderr).toContain("sphere: radius must be a number from 0.001 to 1000, got -1");
      const usage = node(["scripts/render.ts", file, "--cols", "7"]);
      expect(usage.status).toBe(2);
      expect(usage.stderr).toContain("usage: node scripts/render.ts");
      const missing = node(["scripts/render.ts", join(dir, "nope.ts")]);
      expect(missing.status).toBe(2);
      expect(missing.stderr).toContain("no file or folder at");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  test("a .mts scene renders, and --motion skips a photo with a note instead of failing", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "asciikit-test-")));
    try {
      const file = join(dir, "ball.mts");
      writeFileSync(file, `import { sphere } from ${api(dir)};\nexport const prompt = "a ball";\nexport const scene = { parts: [sphere(1)] };\n`);
      const res = node(["scripts/render.ts", file, "tests/scenes/pear.ts", "--motion", "--formats", "txt", "--out", dir]);
      expect(res.status).toBe(0);
      expect(res.stderr).toContain("pear is a photo, which cannot turn");
      expect(readdirSync(dir).sort()).toEqual(["ball-motion.html", "ball.mts", "ball.txt", "pear.txt"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  test("check.ts warns about a part too thin to show", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "asciikit-test-")));
    try {
      const file = join(dir, "thin.ts");
      writeFileSync(file, `import { box, capsule, union } from ${api(dir)};\nexport const prompt = "a box on a hair";\nexport const scene = { parts: [union(box([2, 2, 2]), capsule([0, 1, 0], [0, 3, 0], 0.02))] };\n`);
      const res = node(["scripts/check.ts", file]);
      expect(res.status).toBe(0);
      expect(res.stdout).toContain("warning: capsule radius 0.02");
      writeFileSync(join(dir, "board.ts"), `import { box } from ${api(dir)};\nexport const prompt = "a black board";\nexport const scene = { parts: [box([3, 1.2, 0.2]).tone(0)] };\n`);
      const board = node(["scripts/check.ts", join(dir, "board.ts")]);
      expect(board.stdout).toContain("ok: nothing found");
      expect(board.stdout).toContain("note: ");
      expect(board.stdout).toContain("because of the dark tones you chose");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
