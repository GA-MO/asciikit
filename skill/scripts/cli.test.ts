import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
import { encodePng } from "../lib/png.ts";
import { expandHome, loadScene, parseOptions, sceneFiles } from "./load.ts";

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

describe("a picture given straight to the scripts", () => {
  const pear = (w: number, h: number) => {
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const inside = Math.hypot((x - w / 2) / (h * 0.3), (y - h / 2) / (h * 0.4)) < 1, v = inside ? 60 + Math.round(150 * (x / w)) : 235;
        data.set([v, v, inside ? 40 : 235, 255], (y * w + x) * 4);
      }
    return encodePng({ width: w, height: h, data });
  };
  test("render.ts draws a PNG from a folder whose name has spaces and Thai letters, framed to the picture's shape", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "asciikit-test-")));
    try {
      const folder = join(dir, "\u0E23\u0E39\u0E1B my photos");
      mkdirSync(folder);
      writeFileSync(join(folder, "Tall Pear.PNG"), pear(300, 600));
      const res = node(["scripts/render.ts", join(folder, "Tall Pear.PNG"), "--formats", "txt", "--cols", "40", "--out", dir]);
      expect(res.stderr).toBe("");
      expect(res.status).toBe(0);
      const art = readFileSync(join(dir, "Tall Pear.txt"), "utf8").split("\n");
      expect(art.length).toBeGreaterThan(30);
      expect(art.join("")).toMatch(/[\u2580\u2584\u2588]/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  test("a HEIC picture is refused with what to do instead", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "asciikit-test-")));
    try {
      writeFileSync(join(dir, "IMG_0001.HEIC"), new Uint8Array(64));
      const res = node(["scripts/render.ts", join(dir, "IMG_0001.HEIC")]);
      expect(res.status).toBe(2);
      expect(res.stderr).toContain("IMG_0001.HEIC: HEIC cannot be read. Save or export the picture as PNG or JPEG");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  test("a scene's photo path may start with ~", async () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "asciikit-test-")));
    try {
      writeFileSync(join(dir, "pear.png"), pear(200, 160));
      const fromHome = relative(homedir(), join(dir, "pear.png"));
      if (isAbsolute(fromHome)) return;
      writeFileSync(join(dir, "photo.ts"), `export const prompt = "a pear";\nexport const scene = { photo: ${JSON.stringify(`~/${fromHome.split("\\").join("/")}`)} };\n`);
      const { scene } = await loadScene(join(dir, "photo.ts"));
      expect(scene.kind === "photo" ? [scene.photo.width, scene.photo.height] : []).toEqual([200, 160]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  test("check.ts leaves a ground in bleed out of the subject too", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "asciikit-test-")));
    try {
      const file = join(dir, "ball.ts");
      writeFileSync(file, `import { ground, sphere } from ${api(dir)};\nexport const prompt = "a ball on a floor";\nexport const scene = { parts: [sphere(0.7).at(0, 0.7, 0).rotate(15, 0, 0)], bleed: [ground(3).rotate(15, 0, 0)], cols: 64, aspect: 1.9 };\n`);
      const res = node(["scripts/check.ts", file]);
      expect(res.stdout).toContain("cells without the ground");
      expect(res.stdout).toContain("ok: nothing found that will not read");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  test("~ means the home folder, on the command line and in a scene's photo path", () => {
    expect(expandHome("~/Pictures/pear.png")).toBe(join(homedir(), "Pictures", "pear.png"));
    expect(expandHome("~\\Pictures\\pear.png")).toBe(join(homedir(), "Pictures\\pear.png"));
    expect(expandHome("photos/~pear.png")).toBe("photos/~pear.png");
  });
  test("other files are refused with the kinds that are taken", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "asciikit-test-")));
    try {
      writeFileSync(join(dir, "notes.txt"), "x");
      expect(() => sceneFiles([join(dir, "notes.txt")])).toThrow(/a \.ts or \.mts module, or a picture \(\.png \.jpg \.jpeg \.webp \.gif \.bmp \.avif\)/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  test("check.ts measures a subject without the ground it stands on", () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "asciikit-test-")));
    try {
      const file = join(dir, "egg.ts");
      writeFileSync(file, `import { ellipsoid, ground, union } from ${api(dir)};\nexport const prompt = "an egg on a floor";\nexport const scene = { parts: [union(ellipsoid([0.5, 0.7, 0.5]).at(0, 0.7, 0), ground(2.5)).rotate(15, 0, 0)], cols: 80, aspect: 1.9 };\n`);
      const res = node(["scripts/check.ts", file]);
      expect(res.status).toBe(0);
      expect(res.stdout).toContain("cells without the ground");
      expect(res.stdout).toContain("ok: nothing found that will not read");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
