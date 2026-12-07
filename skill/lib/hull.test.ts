import { describe, expect, test } from "bun:test";
import { draw } from "./draw.ts";
import { spin } from "./motion.ts";
import { coverage, thinParts } from "./readable.ts";
import { MAX_POINTS, hull, parseScene, sphere, type Vec3 } from "./scene.ts";
import { solidOf } from "./solid.ts";
import { RAMP } from "./tone.ts";
import type { V } from "./vec.ts";

const call = (...args: unknown[]) => () => Reflect.apply(hull, undefined, args);
const CUBE: Vec3[] = [[-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1]];
const solid = (x: unknown) => {
  const p = parseScene(x);
  if (p.kind !== "solid") throw new Error("expected a solid scene");
  return p;
};
const sdf = (pts: Vec3[]) => solidOf([hull(pts).node]).d;
const boxSdf = (p: V) => {
  const q = p.map((c) => Math.abs(c) - 1);
  return Math.hypot(...q.map((c) => Math.max(c, 0))) + Math.min(Math.max(...q), 0);
};
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 6 - 3;
const randomPoints = (n: number): V[] => Array.from({ length: n }, (): V => [rand(), rand(), rand()]);

describe("hull checks its corners where they enter", () => {
  test("fewer than 4 corners", () => expect(call([[0, 0, 0], [1, 0, 0], [0, 1, 0]])).toThrow(/^hull: points must be a list of 4 to 64/));
  test(`more than ${MAX_POINTS} corners`, () => expect(call(Array.from({ length: MAX_POINTS + 1 }, (_, i) => [Math.cos(i), Math.sin(i), i / 10]))).toThrow(/^hull: points must be a list of 4 to 64 .* got 65 points/));
  test("not a list", () => expect(call("cube")).toThrow(/^hull: points must be a list/));
  test("a corner with two numbers", () => expect(call([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0]])).toThrow(/^hull: points\[3\] must be an array of 3 numbers/));
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, 1e9, "1", null])
    test(`a coordinate of ${String(bad)}`, () => expect(call([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, bad]])).toThrow(/^hull: points\[3\]\[2\] must be a number from -1000 to 1000/));
  test("repeated corners are dropped, and too few left is an error", () => expect(call([[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]])).toThrow(/^hull: needs at least 4 different corners, got 3/));
  test("all on one plane", () => expect(call([[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0.5, 0.2, 0]])).toThrow(/^hull: the corners all lie on one plane or one line/));
  test("all on one line", () => expect(call([[0, 0, 0], [1, 1, 1], [2, 2, 2], [3, 3, 3]])).toThrow(/one plane or one line/));
  test("a sliver thinner than the smallest size", () => expect(call([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0.3, 0.3, 0.0001]])).toThrow(/^hull: the corners make a sliver/));
  test("repeated corners of a cube still make the cube", () => expect(hull([...CUBE, [1, 1, 1], [-1, -1, -1]]).node).toMatchObject({ kind: "hull", points: CUBE }));
  test("corners inside the hull are left out", () => {
    const n = hull([...CUBE, [0, 0, 0], [0.5, -0.2, 0.1]]).node;
    expect(n.kind === "hull" ? [n.points.length, n.planes.length] : []).toEqual([8, 6]);
  });
  test("fractional and negative corners are fine", () => expect(hull([[-0.25, 0, 0], [0.25, 0, 0], [0, 0.5, -0.125], [0, 0.1, 0.375]]).node.kind).toBe("hull"));
});

describe("hull distance", () => {
  const cube = sdf(CUBE);
  test("matches the exact box distance inside and on the faces", () => {
    for (const p of randomPoints(400).filter((q) => q.every((c) => Math.abs(c) <= 1))) expect(cube(p)).toBeCloseTo(boxSdf(p), 9);
    expect(cube([1, 0.3, -0.2])).toBeCloseTo(0, 12);
  });
  test("outside it never overshoots the true distance, so a ray never steps through", () => {
    for (const p of randomPoints(400)) expect(cube(p)).toBeLessThanOrEqual(boxSdf(p) + 1e-9);
  });
  test("is 1-Lipschitz: it changes no faster than the point moves", () => {
    const gem = sdf([[0, 1.4, 0], [0.9, 0.2, 0.4], [-0.7, 0.3, 0.8], [-0.5, 0.1, -0.9], [0.6, -0.2, -0.7], [0, -1.1, 0.1], [1.1, -0.4, 0.6]]);
    const a = randomPoints(300), b = randomPoints(300);
    a.forEach((p, i) => {
      const q = b[i] ?? p;
      expect(Math.abs(gem(p) - gem(q))).toBeLessThanOrEqual(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) + 1e-9);
    });
  });
});

describe("hull draws flat faces", () => {
  const gem = hull([[0, 1.2, 0], [0.9, 0.1, 0.5], [-0.8, 0.2, 0.7], [-0.6, 0, -0.8], [0.7, -0.1, -0.6], [0, -1, 0]]).rotate(10, 25, 0);
  test("a still fills the frame and its faces take different tones", () => {
    const pic = draw(solid({ parts: [gem], light: "faces", cols: 64 }));
    expect(coverage(pic).cells).toBeGreaterThan(300);
    const chars = pic.kind === "glyphs" ? new Set(pic.modes.dark.cells.flatMap((c) => (c ? [c.ch] : []))) : new Set<string>();
    expect(chars.size).toBeGreaterThanOrEqual(4);
  });
  test("it turns in motion too", () => {
    const frames = spin(solid({ parts: [gem], cols: 48 }), 4, 48, {});
    expect(frames.length).toBe(4);
    expect(frames.every((f) => f.kind === "glyphs" && f.modes.dark.cells.some((c) => c !== null))).toBe(true);
  });
  test("a thin hull gets the rod warning, a chunky one does not", () => {
    const thin = hull([[0, 0, 0], [0.01, 0, 0], [0, 3, 0], [0.005, 1.5, 0.01]]).node, chunky = gem.node;
    expect(thinParts([thin], 3, 64)).toHaveLength(1);
    expect(thinParts([chunky], 2.2, 64)).toEqual([]);
  });
});

describe("rim light", () => {
  const edgeLight = (rim: number) => {
    const pic = draw(solid({ parts: [sphere(1).gloss()], light: "side", tone: { rim }, cols: 64 }));
    if (pic.kind !== "glyphs") return 0;
    const g = pic.modes.dark;
    return g.cells.reduce((sum, c, i) => (i % g.cols > g.cols * 0.6 ? sum + RAMP.indexOf(c?.ch ?? " ") : sum), 0);
  };
  test("lights the far side of a glossy ball that the key light leaves dark", () => expect(edgeLight(1)).toBeGreaterThan(edgeLight(0) * 1.5));
  for (const bad of [-0.1, 2.5, Number.NaN, "1"]) test(`tone.rim of ${String(bad)} is refused`, () => expect(() => parseScene({ parts: [sphere(1)], tone: { rim: bad } })).toThrow(/tone.rim must be a number from 0 to 2/));
});
