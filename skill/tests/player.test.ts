import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { ClipError, parseClip } from "../lib/clip.ts";
import { toClip } from "../lib/export.ts";
import { draw } from "../lib/draw.ts";
import { parseArgs } from "../lib/player.ts";
import { parseScene, sphere } from "../lib/scene.ts";

const solid = (x: unknown) => {
  const p = parseScene(x);
  if (p.kind !== "solid") throw new Error("expected a solid scene");
  return p;
};

const SKILL = join(import.meta.dir, "..");
const good = toClip([draw(solid({ parts: [sphere(1)], cols: 20 }))], "dark", "a ball");

const play = (args: string[], cwd = SKILL) => spawnSync(process.execPath, [join(SKILL, "scripts", "play.ts"), ...args], { cwd, encoding: "utf8", timeout: 120_000 });

describe("clip files are checked before they play", () => {
  test("an export reads back as is", () => expect(parseClip(JSON.parse(JSON.stringify(good)))).toEqual(good));
  test("a clip as tall as render.ts draws (320 columns at aspect 0.5, 513 lines) is accepted", () => {
    const line = " ".repeat(320), frame = { text: Array.from({ length: 513 }, () => line).join("\n"), fg: ".".repeat(320 * 513), bg: null };
    expect(parseClip({ ...good, cols: 320, rows: 513, modes: { dark: { ...good.modes.dark, frames: [frame] } } }).rows).toBe(513);
  });
  test("toClip refuses more frames than a player reads, and names the flag", () => expect(() => toClip(Array.from({ length: 241 }, () => draw(solid({ parts: [sphere(1)], cols: 16 }))), "dark", "x")).toThrow(/at most 240 frames, got 241; lower --frames/));
  const broken: [string, unknown, RegExp][] = [
    ["not an object", [1, 2], /not an asciikit clip object/],
    ["no version", { cols: 2 }, /no "asciikit": 1 field/],
    ["a newer version", { ...good, asciikit: 2 }, /version 2; this player reads version 1/],
    ["NaN fps", { ...good, fps: Number.NaN }, /"fps" must be a number from 1 to 60/],
    ["negative cols", { ...good, cols: -3 }, /"cols" must be a whole number from 1 to 320/],
    ["fractional rows", { ...good, rows: 2.5 }, /"rows" must be a whole number/],
    ["huge cols", { ...good, cols: 1e9 }, /"cols" must be a whole number from 1 to 320/],
    ["an unknown theme", { ...good, modes: { sepia: good.modes.dark } }, /unknown key "sepia"/],
    ["no frames", { ...good, modes: { dark: { ...good.modes.dark, frames: [] } } }, /list of 1 to 240 frames/],
    ["text of the wrong size", { ...good, modes: { dark: { ...good.modes.dark, frames: [{ text: "x", fg: "0" }] } } }, /lines of 20 characters/],
    ["a bad grey", { ...good, modes: { dark: { ...good.modes.dark, ink: ["red"] } } }, /16 colours/],
  ];
  for (const [what, value, why] of broken)
    test(`${what} is refused with a fix`, () => {
      expect(() => parseClip(value, "x.json")).toThrow(ClipError);
      expect(() => parseClip(value, "x.json")).toThrow(why);
      expect(() => parseClip(value, "x.json")).toThrow(/render\.ts <scene\.ts> --formats json/);
    });
});

describe("asciikit (npx) arguments", () => {
  test("defaults", () => expect(parseArgs(["a.json"])).toMatchObject({ mode: "dark", seconds: null, cols: null, frames: 12 }));
  test("--light and --seconds", () => expect(parseArgs(["a.json", "--light", "--seconds", "2.5"])).toMatchObject({ mode: "light", seconds: 2.5 }));
  const bad: [string[], RegExp][] = [
    [[], /name a scene/],
    [["a.json", "b.json"], /name one scene, clip or folder, got 2/],
    [["a.json", "--seconds", "NaN"], /plain number/],
    [["a.json", "--seconds", "-1"], /plain number|from 0.5 to 3600/],
    [["a.json", "--seconds", "0"], /from 0.5 to 3600/],
    [["a.json", "--seconds", "99999"], /from 0.5 to 3600/],
    [["a.json", "--seconds"], /needs a value/],
    [["a.json", "--cols", "12.5"], /whole number from 16 to 320/],
    [["a.json", "--light=yes"], /takes no value/],
    [["a.json", "--light", "--light"], /given twice/],
    [["a.json", "--speed", "2"], /unknown option "--speed"/],
  ];
  for (const [args, why] of bad) test(`${JSON.stringify(args)} is refused`, () => expect(() => parseArgs(args)).toThrow(why));
});

describe("asciikit plays clips and scenes, and explains what it cannot play", () => {
  const dir = mkdtempSync(join(tmpdir(), "asciikit-play-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "ball.json"), JSON.stringify(good));
  writeFileSync(join(dir, "broken.json"), '{"asciikit": 1, "cols": ');
  writeFileSync(join(dir, "notes.txt"), "hello");
  writeFileSync(join(dir, "plain.ts"), 'export const prompt = "x";\nexport const scene = { photo: "nope.png" };\n');
  writeFileSync(join(dir, "noprompt.ts"), `import { sphere } from ${JSON.stringify(join(SKILL, "lib", "scene.ts").replaceAll("\\", "/"))};\nexport const scene = { parts: [sphere(1)] };\n`);
  writeFileSync(join(dir, "ring.ts"), `import { torus, type Scene } from ${JSON.stringify(join(SKILL, "lib", "scene.ts").replaceAll("\\", "/"))};\nexport const prompt = "a ring";\nexport const scene: Scene = { parts: [torus(1, 0.3).rotate(60, 0, 0)], cols: 24 };\n`);
  test("a clip prints its first frame when the output is not a terminal", () => {
    const r = play([join(dir, "ball.json")]);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("\x1b[");
    expect(r.stdout).toMatch(/[%@#]/);
    expect(r.stdout.replace(/\n$/, "").split("\n").every((l) => l.startsWith("\x1b[2K"))).toBe(true);
  });
  test("a scene file is drawn by the kit it imports and played", () => {
    const r = play([join(dir, "ring.ts"), "--frames", "4", "--light"]);
    expect(r.stderr).toContain("drawing ring.ts: 4 frames");
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/[=+*#]/);
  }, 120_000);
  const fails: [string, string[], RegExp][] = [
    ["broken JSON", [join(dir, "broken.json")], /broken\.json is not valid JSON/],
    ["a file that is not a clip or scene", [join(dir, "notes.txt")], /play a scene \(\.ts or \.mts\), a clip \(\.json\)/],
    ["a missing file", [join(dir, "gone.json")], /no file or folder at/],
    ["a scene that does not use the kit", [join(dir, "plain.ts")], /does not import the asciikit kit/],
  ];
  for (const [what, args, why] of fails)
    test(`${what} exits with a message`, () => {
      const r = play(args);
      expect(r.status).not.toBe(0);
      expect(r.stderr).toMatch(why);
    });
  test("a scene error names the file once", () => {
    const r = play([join(dir, "noprompt.ts"), "--frames", "4"]);
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/^noprompt\.ts: must export prompt/m);
    expect(r.stderr).not.toContain("noprompt.ts: noprompt.ts:");
  });
  test("a folder with no clips says how to make one", () => {
    const empty = mkdtempSync(join(tmpdir(), "asciikit-empty-"));
    writeFileSync(join(empty, "package.json"), '{"type":"module"}');
    const r = play([empty]);
    rmSync(empty, { recursive: true, force: true });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/no \.json clips in .*--formats json --motion/);
  });
});

describe("the built files match their sources", () => {
  test("bun scripts/build.ts --check", () => {
    const r = spawnSync(process.execPath, [join(SKILL, "..", "scripts", "build.ts"), "--check"], { encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
  });
});
