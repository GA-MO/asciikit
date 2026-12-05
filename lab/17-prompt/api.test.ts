import { describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Art } from "../core/art.ts";
import { box, capsule, cone, cylinder, ellipsoid, intersect, parseScene, parseSceneModule, pyramid, smoothUnion, sphere, subtract, text3d, torus, union, wedge, type Scene, type Shape } from "./api.ts";
import { drawScene, loadSceneFile, solidOf } from "./draw.ts";

const draw = (parts: Shape[], extra: Partial<Scene> = {}) => drawScene({ parts, ...extra }, 32).then((d) => d.art);
const text = (a: Art) => a.cells.map((c) => c.ch).join("");
const inked = (a: Art) => {
  const cols: number[] = [], rows: number[] = [];
  a.cells.forEach((c, i) => {
    if (c.ch !== " ") {
      cols.push(i % a.cols);
      rows.push(Math.floor(i / a.cols));
    }
  });
  return { w: Math.max(...cols) - Math.min(...cols) + 1, h: Math.max(...rows) - Math.min(...rows) + 1, left: Math.min(...cols), right: Math.max(...cols) };
};
const meanTone = (a: Art, from: number, to: number) => {
  let s = 0, n = 0;
  a.cells.forEach((c, i) => {
    const col = i % a.cols;
    if (c.ch !== " " && col >= from && col < to) {
      s += c.fg;
      n++;
    }
  });
  return s / n;
};

describe("sizes and numbers are checked where they enter", () => {
  for (const r of [Number.NaN, 0, -1, Number.POSITIVE_INFINITY, 0.0001, 5000]) test(`sphere(${r}) is rejected`, () => expect(() => sphere(r)).toThrow(/sphere: radius must be a number from 0.001 to 1000/));
  test("a string where a number belongs is rejected", () => expect(() => Reflect.apply(sphere, undefined, ["1"])).toThrow(/got "1"/));
  test("box needs three sides", () => expect(() => Reflect.apply(box, undefined, [[1, 1]])).toThrow(/box: size must be an array of 3 numbers \[x, y, z\], got \[1, 1\]/));
  test("box rejects a negative side", () => expect(() => box([1, -1, 1])).toThrow(/box: size\[1\]/));
  test("box rejects round over half the smallest side", () => expect(() => box([1, 2, 2], 0.6)).toThrow(/box: round must be from 0 to half the smallest side \(0.5\)/));
  test("cylinder rejects a negative round", () => expect(() => cylinder(1, 1, -0.1)).toThrow(/cylinder: round/));
  test("cone rejects a negative top radius", () => expect(() => cone(1, 1, -1)).toThrow(/cone: topRadius/));
  test("capsule rejects equal ends", () => expect(() => capsule([0, 0, 0], [0, 0, 0], 0.2)).toThrow(/capsule: from and to must be different points/));
  test("capsule rejects an end that swallows the other", () => expect(() => capsule([0, 0, 0], [0, 0.1, 0], 1, 0.2)).toThrow(/swallows/));
  test("capsule rejects a NaN point", () => expect(() => capsule([0, Number.NaN, 0], [0, 1, 0], 0.2)).toThrow(/capsule: from\[1\]/));
  test("ellipsoid rejects a zero radius", () => expect(() => ellipsoid([1, 0, 1])).toThrow(/ellipsoid: radii\[1\]/));
  test("torus, wedge and pyramid reject zero", () => {
    expect(() => torus(0, 1)).toThrow(/torus: ringRadius/);
    expect(() => wedge([1, 1, 0])).toThrow(/wedge: size\[2\]/);
    expect(() => pyramid(1, 0)).toThrow(/pyramid: height/);
  });
  test("transforms reject NaN, infinity and zero scale", () => {
    expect(() => sphere(1).at(0, Number.NaN, 0)).toThrow(/at: y must be a number/);
    expect(() => sphere(1).rotate(Number.POSITIVE_INFINITY, 0, 0)).toThrow(/rotate: x/);
    expect(() => sphere(1).scale(0)).toThrow(/scale: factor/);
    expect(() => sphere(1).scale(-2)).toThrow(/scale: factor/);
  });
  test("tone must be from 0 to 1", () => {
    expect(() => sphere(1).tone(1.5)).toThrow(/tone: must be a number from 0/);
    expect(() => sphere(1).tone(-0.1)).toThrow(/tone/);
  });
});

describe("operations", () => {
  test("union needs a shape", () => expect(() => union()).toThrow(/union: needs at least 1 shape, got 0/));
  test("smoothUnion needs its radius last", () => {
    const a = sphere(1), b = sphere(1);
    expect(() => Reflect.apply(smoothUnion, undefined, [a, b])).toThrow(/smoothUnion: the last argument must be the blend radius/);
    expect(() => smoothUnion(a, b, 0)).toThrow(/smoothUnion: radius/);
    expect(() => smoothUnion(a, 0.2)).toThrow(/smoothUnion: needs at least 2 shapes/);
  });
  test("subtract needs something to cut", () => expect(() => subtract(sphere(1))).toThrow(/subtract: needs at least one shape to cut away/));
  test("intersect needs two shapes", () => expect(() => intersect(sphere(1))).toThrow(/intersect: needs at least 2 shapes/));
  test("a non-shape argument is named", () => expect(() => Reflect.apply(union, undefined, [sphere(1), { r: 1 }])).toThrow(/union: argument 2 must be a shape made with this API/));
});

describe("text3d", () => {
  test("rejects an empty string", () => expect(() => text3d("  ")).toThrow(/text3d: text must be a non-empty string/));
  test("names an unsupported character and its index", () => expect(() => text3d("Aก")).toThrow(/text3d: character "ก" \(U\+0E01\) at index 1 is not supported/));
  test("rejects a newline", () => expect(() => text3d("A\nB")).toThrow(/U\+000A/));
  test("rejects text too long to read", () => expect(() => text3d("ABCDEFGHIJKLM")).toThrow(/at most 12 characters/));
  test("rejects a bad size", () => expect(() => text3d("A", { size: 0 })).toThrow(/text3d: size/));
  test("draws letters", async () => {
    const a = await draw([text3d("OK")]);
    const box = inked(a);
    expect(box.w).toBeGreaterThan(box.h);
  }, 60000);
});

describe("scene files", () => {
  test("an empty parts list is rejected", () => expect(() => parseScene({ parts: [] })).toThrow(/parts is empty/));
  test("a bare shape gets a hint", () => expect(() => parseScene(sphere(1))).toThrow(/wrap it: \{ parts: \[shape\] \}/));
  test("a non-shape part is named", () => expect(() => parseScene({ parts: [sphere(1), 3] })).toThrow(/parts\[1\] must be a shape/));
  test("an unknown light lists the choices", () => expect(() => parseScene({ parts: [sphere(1)], light: "left" })).toThrow(/light must be one of "upper-left", "upper-right", "top", "front", got "left"/));
  test("a module needs a prompt", () => expect(() => parseSceneModule({ scene: { parts: [sphere(1)] } }, "x.ts")).toThrow(/x.ts: must export prompt/));
  test("a module needs a scene", () => expect(() => parseSceneModule({ prompt: "p" }, "x.ts")).toThrow(/x.ts: must export scene/));
  test("a missing file is named", () => expect(loadSceneFile(join(import.meta.dir, "scenes", "nope.ts"))).rejects.toThrow(/scene file not found/));
  test("the worked example loads", async () => expect((await loadSceneFile(join(import.meta.dir, "scenes", "example.ts"))).prompt.length).toBeGreaterThan(0));
});

describe("drawing", () => {
  test("a scene cut down to nothing says so", () => expect(draw([subtract(sphere(1), sphere(2))])).rejects.toThrow(/scene is empty/));
  test("intersecting parts that do not touch says so", () => expect(draw([intersect(sphere(1), sphere(1).at(5, 0, 0))])).rejects.toThrow(/scene is empty/));
  test("columns outside 8 to 400 are rejected", () => expect(drawScene({ parts: [sphere(1)] }, 7)).rejects.toThrow(/cols must be an integer from 8 to 400/));
  test("the camera frames any size the same way", async () => expect(text(await draw([sphere(0.01).at(50, 0, 0)]))).toBe(text(await draw([sphere(500)]))));
  test("the default light comes from the upper left", async () => {
    const a = await draw([sphere(1)]);
    expect(meanTone(a, 0, 16)).toBeGreaterThan(meanTone(a, 16, 32));
  });
  test("light upper-right flips that", async () => {
    const a = await draw([sphere(1)], { light: "upper-right" });
    expect(meanTone(a, 16, 32)).toBeGreaterThan(meanTone(a, 0, 16));
  });
  test("rotate z by 90 turns a tall box on its side", async () => {
    const tall = inked(await draw([box([0.5, 2, 0.5])]));
    const lying = inked(await draw([box([0.5, 2, 0.5]).rotate(0, 0, 90)]));
    expect(tall.h).toBeGreaterThan(tall.w);
    expect(lying.w).toBeGreaterThan(lying.h * 2);
  });
  test("rotate y by 90 turns the front (+z) to the right of the picture", async () => {
    const solid = await solidOf({ parts: [capsule([0, 0, 0], [0, 0, 1], 0.2).rotate(0, 90, 0)] });
    expect(solid.d([1, 0, 0])).toBeLessThan(0);
    expect(solid.d([0, 0, 1])).toBeGreaterThan(0);
  });
  test("rotate x by 90 tips the top toward the viewer", async () => {
    const solid = await solidOf({ parts: [capsule([0, 0, 0], [0, 1, 0], 0.2).rotate(90, 0, 0)] });
    expect(solid.d([0, 0, 1])).toBeLessThan(0);
  });
  test("mirrorX adds the mirror image across x = 0", async () => {
    const solid = await solidOf({ parts: [sphere(0.3).at(-1, 0, 0).mirrorX()] });
    expect(solid.d([-1, 0, 0])).toBeLessThan(0);
    expect(solid.d([1, 0, 0])).toBeLessThan(0);
  });
  test("a dark tone draws darker than a bright part", async () => {
    const a = await draw([sphere(1).at(-1.2, 0, 0), sphere(1).at(1.2, 0, 0).tone(0)], { light: "front" });
    expect(meanTone(a, 0, 16)).toBeGreaterThan(meanTone(a, 16, 32) * 1.5);
  });
});

describe("API.md", () => {
  const doc = readFileSync(join(import.meta.dir, "API.md"), "utf8");
  const blocks = [...doc.matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1] ?? "").filter((b) => b.includes("export const scene"));
  test("has the template and three examples", () => expect(blocks.length).toBe(4));
  test("the mushroom example is scenes/example.ts", () => expect(blocks).toContain(readFileSync(join(import.meta.dir, "scenes", "example.ts"), "utf8")));
  blocks.forEach((code, i) =>
    test(`code block ${i + 1} renders`, async () => {
      const out = join(import.meta.dir, "out");
      mkdirSync(out, { recursive: true });
      const file = join(out, `doc-block-${i + 1}.ts`);
      await Bun.write(file, code);
      const { scene } = await loadSceneFile(file);
      expect(inked((await drawScene(scene, 32)).art).w).toBeGreaterThan(8);
    }, 60000),
  );
});
