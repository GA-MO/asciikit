import { describe, expect, test } from "bun:test";
import { box, capsule, cone, cylinder, ellipsoid, extrude, intersect, parseScene, parseSceneModule, smoothUnion, sphere, subtract, text3d, torus, union, wedge, type Vec2 } from "./scene.ts";
import { TEXT_CHARS, lettering } from "./font3d.ts";

const BAD_NUMBERS: unknown[] = [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 1e9, "1", null];
const call = (fn: (...args: never[]) => unknown, ...args: unknown[]) => () => Reflect.apply(fn, undefined, args);
const method = (name: "tone" | "glow", ...args: unknown[]) => () => Reflect.apply(sphere(1)[name], sphere(1), args);

describe("sizes are checked where they enter", () => {
  for (const bad of BAD_NUMBERS) {
    test(`sphere(${String(bad)}) names the function and the argument`, () => expect(call(sphere, bad)).toThrow(/^sphere: radius must be a number from 0.001 to 1000/));
    test(`torus tube ${String(bad)}`, () => expect(call(torus, 1, bad)).toThrow(/^torus: tubeRadius/));
  }
  test("a fractional size is fine", () => expect(sphere(0.25).node).toEqual({ kind: "sphere", r: 0.25 }));
  test("box needs three sides", () => expect(call(box, [1, 1])).toThrow(/box: size must be an array of 3 numbers/));
  test("box round past half the smallest side", () => expect(() => box([1, 2, 2], 0.6)).toThrow(/box: round must be from 0 to 0.5/));
  test("cylinder round must be a number", () => expect(() => cylinder(1, 1, Number.NaN)).toThrow(/cylinder: round/));
  test("cone top radius cannot be negative", () => expect(() => cone(1, 1, -1)).toThrow(/cone: topRadius/));
  test("ellipsoid radii with a string", () => expect(call(ellipsoid, [1, "2", 1])).toThrow(/ellipsoid: radii\[1\]/));
  test("wedge with a zero side", () => expect(() => wedge([1, 0, 1])).toThrow(/wedge: size\[1\]/));
  test("positions past 1000 are refused", () => expect(() => sphere(1).at(0, 1001, 0)).toThrow(/at: y must be a number from -1000 to 1000/));
  test("angles must be numbers", () => expect(() => sphere(1).rotate(Number.NaN, 0, 0)).toThrow(/rotate: x/));
  test("scale of zero is refused", () => expect(() => sphere(1).scale(0)).toThrow(/scale: factor/));
});

describe("capsule", () => {
  test("same end twice", () => expect(() => capsule([0, 0, 0], [0, 0, 0], 0.1)).toThrow(/different points/));
  test("one end swallows the other", () => expect(() => capsule([0, 0, 0], [0, 0.1, 0], 1, 0.1)).toThrow(/swallows/));
  test("tapered", () => expect(capsule([0, 0, 0], [0, 1, 0], 0.2, 0.1).node).toMatchObject({ r: 0.2, r2: 0.1 }));
});

describe("tone and glow", () => {
  for (const bad of [-0.1, 1.1, Number.NaN, "0.5"]) {
    test(`tone(${String(bad)})`, () => expect(method("tone", bad)).toThrow(/^tone: must be a number from 0/));
    test(`glow(${String(bad)})`, () => expect(method("glow", bad)).toThrow(/^glow: must be a number from 0/));
  }
  test("0 and 1 are the ends", () => expect(sphere(1).tone(0).tone(1).node.kind).toBe("tone"));
});

describe("combining", () => {
  test("union of nothing", () => expect(() => union()).toThrow(/union: needs at least 1 shape/));
  test("union of a plain object", () => expect(call(union, { node: { kind: "sphere", r: 1 } })).toThrow(/union: argument 1 must be a shape made with this API/));
  test("smoothUnion without its radius", () => expect(call(smoothUnion, sphere(1), sphere(1))).toThrow(/smoothUnion: the last argument must be the blend radius/));
  test("smoothUnion of one shape", () => expect(() => smoothUnion(sphere(1), 0.2)).toThrow(/needs at least 2 shapes/));
  test("subtract with nothing to cut", () => expect(() => subtract(sphere(1))).toThrow(/at least one shape to cut away/));
  test("intersect of one", () => expect(() => intersect(sphere(1))).toThrow(/intersect: needs at least 2/));
});

describe("extrude", () => {
  const square: Vec2[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  test("a square", () => expect(extrude(square, 0.2).node.kind).toBe("extrude"));
  test("two points", () => expect(() => extrude([[0, 0], [1, 1]], 0.2)).toThrow(/3 to 64/));
  test("all on one line", () => expect(() => extrude([[0, 0], [1, 1], [2, 2]], 0.2)).toThrow(/no area/));
  test("a bow tie crosses itself", () => expect(() => extrude([[0, 0], [1, 1], [1, 0], [0, 1]], 0.2)).toThrow(/crosses itself/));
  test("a point with three numbers", () => expect(call(extrude, [[0, 0, 0], [1, 0], [1, 1]], 0.2)).toThrow(/points\[0\] must be \[x, y\]/));
  test("a huge list", () => expect(() => extrude(Array.from({ length: 65 }, (_, i): Vec2 => [Math.cos(i), Math.sin(i)]), 0.2)).toThrow(/3 to 64/));
});

describe("text3d", () => {
  test("every listed character has a glyph", () => expect(lettering(TEXT_CHARS).width).toBeGreaterThan(10));
  test("lowercase letters are drawn", () => expect(text3d("hello ascii").node.kind).toBe("text"));
  test("an accented letter is refused with its code point", () => expect(() => text3d("caf\u00e9")).toThrow(/U\+00E9/));
  test("Thai is refused with its code point", () => expect(() => text3d(String.fromCodePoint(0x0e2a, 0x0e27, 0x0e31))).toThrow(/U\+0E2A/));
  test("an emoji counts as one character", () => expect(() => text3d("A😀")).toThrow(/U\+1F600/));
  test("13 characters", () => expect(() => text3d("ABCDEFGHIJKLM")).toThrow(/at most 12/));
  test("only spaces", () => expect(() => text3d("   ")).toThrow(/non-empty/));
  test("a newline", () => expect(() => text3d("A\nB")).toThrow(/not supported/));
  test("a letter is solid inside its stroke and empty in its counter", () => {
    const o = lettering("O");
    expect(o.distance(-0.25, 0)).toBeLessThan(0);
    expect(o.distance(0, 0)).toBeGreaterThan(0);
  });
});

describe("parseScene", () => {
  test("defaults the light and edges", () => expect(parseScene({ parts: [sphere(1)] })).toMatchObject({ kind: "solid", light: "upper-left", edges: false }));
  test("a bare shape", () => expect(() => parseScene(sphere(1))).toThrow(/wrap it: \{ parts: \[shape\] \}/));
  test("no parts", () => expect(() => parseScene({ parts: [] })).toThrow(/parts is empty/));
  test("parts that are not shapes", () => expect(() => parseScene({ parts: [1] })).toThrow(/parts\[0\] must be a shape/));
  test("an unknown light", () => expect(() => parseScene({ parts: [sphere(1)], light: "sun" })).toThrow(/light must be one of "upper-left"/));
  test("a placed light keeps its position", () => expect(parseScene({ parts: [sphere(1)], light: { at: [-2, 3, -4] } })).toMatchObject({ light: { at: [-2, 3, -4] } }));
  test("a placed light at a fractional position", () => expect(parseScene({ parts: [sphere(1)], light: { at: [0.5, 1.25, -2.75] } })).toMatchObject({ light: { at: [0.5, 1.25, -2.75] } }));
  for (const [what, light, why] of [
    ["inside the subject", { at: [0, 0, 0] }, /keep it from 1.5 to 50 away/],
    ["too far", { at: [0, 0, -1e6] }, /keep it from 1.5 to 50 away/],
    ["two numbers", { at: [1, 2] }, /light.at must be \[x, y, z\]/],
    ["a NaN", { at: [1, Number.NaN, -3] }, /light.at must be \[x, y, z\]/],
    ["strings", { at: ["1", "2", "-3"] }, /light.at must be \[x, y, z\]/],
    ["no position", {}, /light.at must be \[x, y, z\]/],
    ["an extra key", { at: [0, 2, -3], power: 2 }, /unknown key "power"/],
    ["a bare list", [0, 2, -3], /or \{ at: \[x, y, z\] \}/],
    ["as a number", 3, /or \{ at: \[x, y, z\] \}/],
  ] as const) test(`a placed light ${what}`, () => expect(() => parseScene({ parts: [sphere(1)], light })).toThrow(why));
  test("a misspelt key", () => expect(() => parseScene({ parts: [sphere(1)], ligth: "top" })).toThrow(/unknown key "ligth"/));
  test("edges as a string", () => expect(() => parseScene({ parts: [sphere(1)], edges: "yes" })).toThrow(/edges must be true or false/));
  test("a photo path", () => expect(parseScene({ photo: "pear.png" })).toEqual({ kind: "photo", photo: "pear.png", tone: {}, cols: null, aspect: 1.425 }));
  test("a photo with the wrong byte count", () => expect(() => parseScene({ photo: { width: 2, height: 2, data: new Uint8Array(3) } })).toThrow(/2 × 2 × 4|width × height × 4/));
  test("a photo of zero width", () => expect(() => parseScene({ photo: { width: 0, height: 2, data: new Uint8Array(0) } })).toThrow(/width must be a whole number/));
  test("a photo with parts too", () => expect(() => parseScene({ photo: "a.png", parts: [] })).toThrow(/unknown key "parts"/));
  test("aspect rides with the scene and defaults to 1.425", () => {
    expect(parseScene({ parts: [sphere(1)], aspect: 0.8 })).toMatchObject({ aspect: 0.8 });
    expect(parseScene({ parts: [sphere(1)] })).toMatchObject({ aspect: 1.425 });
  });
  for (const bad of [0.4, 3.5, Number.NaN, "1"]) test(`aspect ${String(bad)} is refused`, () => expect(() => parseScene({ parts: [sphere(1)], aspect: bad })).toThrow(/aspect \(frame width over height\) must be a number from 0.5 to 3/));
  test("cols rides with the scene", () => expect(parseScene({ parts: [sphere(1)], cols: 120 })).toMatchObject({ cols: 120 }));
  for (const bad of [15, 321, 96.5, "96", Number.NaN]) test(`cols ${String(bad)} is refused`, () => expect(() => parseScene({ parts: [sphere(1)], cols: bad })).toThrow(/cols must be a whole number from 16 to 320/));
  test("tone settings ride with the scene", () => expect(parseScene({ parts: [sphere(1)], tone: { ambient: 0.2 } })).toMatchObject({ tone: { ambient: 0.2 } }));
  test("a tone setting out of range", () => expect(() => parseScene({ parts: [sphere(1)], tone: { exposure: 9 } })).toThrow(/tone.exposure must be a number from -3 to 3, got 9/));
  test("an unknown tone setting", () => expect(() => parseScene({ parts: [sphere(1)], tone: { brightness: 1 } })).toThrow(/unknown key "brightness"/));
  test("tone as a number", () => expect(() => parseScene({ parts: [sphere(1)], tone: 1 })).toThrow(/tone must be an object/));
  test("a module without a prompt", () => expect(() => parseSceneModule({ scene: { parts: [sphere(1)] } }, "x.ts")).toThrow(/x.ts: must export prompt/));
  test("a module without a scene", () => expect(() => parseSceneModule({ prompt: "a ball" }, "x.ts")).toThrow(/must export scene/));
});

describe("look, lens and letter weight", () => {
  test("look is glyphs or blocks", () => {
    expect(parseScene({ parts: [sphere(1)] })).toMatchObject({ look: "glyphs" });
    expect(parseScene({ parts: [sphere(1)], look: "blocks" })).toMatchObject({ look: "blocks" });
    expect(() => parseScene({ parts: [sphere(1)], look: "braille" })).toThrow(/look must be "glyphs".*or "blocks"/);
  });
  test("fov is a lens angle from 15 to 75 degrees", () => {
    expect(parseScene({ parts: [sphere(1)], fov: 45 })).toMatchObject({ fov: 45 });
    for (const bad of [10, 80, "45", Number.NaN]) expect(() => parseScene({ parts: [sphere(1)], fov: bad })).toThrow(/fov \(the lens angle in degrees/);
  });
  test("text3d weight is checked and stored", () => {
    expect(text3d("A", { weight: 0.08 }).node).toMatchObject({ weight: 0.08 });
    expect(() => text3d("A", { weight: 0.3 })).toThrow(/text3d: weight .* from 0.05 to 0.16/);
  });
  test("stroke ends are square: the corner beside the top of an I is inside the letter", () => {
    const i = lettering("I");
    expect(i.distance(0.09, 0.5)).toBeLessThan(0);
    expect(i.distance(-0.1, -0.5)).toBeLessThan(0);
  });
  test("C stays open on the right where G closes", () => {
    const at = (ch: string) => lettering(ch).distance(0.23, 0);
    expect(at("C")).toBeGreaterThan(at("G") + 0.05);
  });
  test("a lighter weight thins the stroke", () => expect(lettering("I", 0.06).distance(0.1, 0)).toBeGreaterThan(lettering("I", 0.12).distance(0.1, 0)));
});
