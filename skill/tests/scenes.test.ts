import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { draw } from "../lib/draw.ts";
import { LIGHTS, LIGHT_NAMES } from "../lib/lights.ts";
import { solidExtent } from "../lib/raymarch.ts";
import { coverage, thinParts } from "../lib/readable.ts";
import type { Node } from "../lib/scene.ts";
import { solidOf } from "../lib/solid.ts";
import { loadScene } from "../scripts/load.ts";

const SKILL = join(import.meta.dirname, "..");
const ROOT = join(SKILL, "..");
const EXAMPLES = join(SKILL, "examples");
const FIXTURES = join(SKILL, "tests", "scenes");
const tsIn = (dir: string) => readdirSync(dir).filter((n) => n.endsWith(".ts")).sort();

const examples = await Promise.all(tsIn(EXAMPLES).map((f) => loadScene(join(EXAMPLES, f))));
const fixtures = await Promise.all(tsIn(FIXTURES).map((f) => loadScene(join(FIXTURES, f))));

describe("every example and test scene draws a readable picture", () => {
  for (const { name, scene } of [...examples, ...fixtures])
    test(name, () => {
      const cov = coverage(draw(scene));
      expect(cov.cells).toBeGreaterThan(250);
      expect(cov.spanRows).toBeGreaterThan(cov.rows / 3);
    }, 60_000);
});

describe("examples are few, pass their own check and cover the kit", () => {
  test("between 4 and 14 examples", () => {
    expect(examples.length).toBeGreaterThanOrEqual(4);
    expect(examples.length).toBeLessThanOrEqual(14);
  });
  for (const { name, scene } of examples)
    test(`${name} has no thin-part warning`, () => {
      if (scene.kind === "photo") return;
      const box = solidExtent(solidOf(scene.parts.map((p) => p.node)));
      expect(thinParts(scene.parts.map((p) => p.node), box.hi[1] - box.lo[1], scene.cols ?? 64)).toEqual([]);
    }, 60_000);
  const kinds = new Set<string>();
  const walk = (n: Node) => {
    kinds.add(n.kind);
    if ("kids" in n) n.kids.forEach(walk);
    if ("kid" in n) walk(n.kid);
    if (n.kind === "subtract") [n.base, ...n.cutters].forEach(walk);
    if (n.kind === "blend") [n.a, n.b].forEach(walk);
  };
  for (const { scene } of examples) if (scene.kind === "solid") scene.parts.forEach((p) => walk(p.node));
  const ALL = ["sphere", "ellipsoid", "box", "cylinder", "cone", "capsule", "torus", "wedge", "ogive", "extrude", "hull", "text", "mesh", "union", "smooth", "subtract", "intersect", "blend", "move", "rotate", "scale", "tone", "glow", "emit", "mirror", "ground", "glass", "gloss"];
  test("every solid, mesh, combiner and transform appears in some example (pyramid only in tests/scenes/gem.ts)", () => expect(ALL.filter((k) => !kinds.has(k))).toEqual([]));
  test("edges, a scene tone, cols and a non-default aspect appear", () => {
    expect(examples.some((e) => e.scene.kind === "solid" && e.scene.edges)).toBe(true);
    expect(examples.some((e) => Object.keys(e.scene.tone).length > 0)).toBe(true);
    expect(examples.every((e) => e.scene.cols !== null)).toBe(true);
    expect(examples.some((e) => e.scene.aspect !== 1.425)).toBe(true);
  });
  test("examples use both a point light and an even directional light, three styles at least", () => {
    const used = new Set(examples.flatMap((e) => (e.scene.kind === "solid" && typeof e.scene.light === "string" ? [e.scene.light] : [])));
    expect(used.size).toBeGreaterThanOrEqual(3);
    expect([...used].some((l) => LIGHTS[l].kind === "point")).toBe(true);
    expect([...used].some((l) => LIGHTS[l].kind === "directional")).toBe(true);
    expect(LIGHT_NAMES.length).toBeGreaterThan(used.size - 1);
  });
});

describe("published files are English", () => {
  const THAI = /[\u0E00-\u0E7F]/;
  const published = ["README.md", join("skill", "SKILL.md"), ...tsIn(EXAMPLES).map((f) => join("skill", "examples", f))];
  for (const f of published) test(`${f} has no Thai text`, () => expect(THAI.test(readFileSync(join(ROOT, f), "utf8"))).toBe(false));
  test("example names are lowercase English words", () => expect(tsIn(EXAMPLES).filter((f) => !/^[a-z]+(?:-[a-z]+)*\.ts$/.test(f))).toEqual([]));
  for (const { name, prompt } of examples)
    test(`${name}'s prompt is an art direction that names the light`, () => {
      expect(prompt.length).toBeGreaterThan(120);
      expect(prompt).toMatch(/light/i);
    });
});
