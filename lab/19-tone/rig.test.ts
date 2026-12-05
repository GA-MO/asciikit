import { describe, expect, test } from "bun:test";
import { LIGHT } from "../core/frame.ts";
import { len, norm } from "../core/vec.ts";
import { GL_SCENE_IDS } from "../14-webgl/gl-scenes.ts";
import { sceneParams } from "./map.ts";
import { parseRigs, rigsOf } from "./rig.ts";

const rigs = rigsOf((id) => sceneParams(id, "motion"));

describe("scene lights for the WebGL page", () => {
  test("they survive the page's JSON and match 13's direction scene by scene", () => {
    const parsed = parseRigs(JSON.parse(JSON.stringify(rigs)));
    for (const id of GL_SCENE_IDS) {
      const p = sceneParams(id, "motion"), rig = parsed[id];
      expect(rig).toEqual(rigs[id]);
      expect(rig.zoom).toBe(p.stage?.zoom ?? 1);
      expect([rig.directional, rig.falloff, rig.diffuse, rig.spec, rig.specPow, rig.rim, rig.ao]).toEqual([p.directional, p.falloff, p.diffuse, p.spec, p.specPow, p.rim, p.ao]);
      expect(norm(rig.at).map((x) => +x.toFixed(9))).toEqual(norm(p.light).map((x) => +x.toFixed(9)));
      expect(rig.crease).toEqual(p.crease ?? null);
    }
  });

  test("undirected scenes keep the tuned point light and no turn", () => {
    for (const id of ["torus", "sphere", "logo"] as const) {
      expect(rigs[id].at).toEqual(LIGHT);
      expect(rigs[id].turn).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
      expect(rigs[id].crease).toBeNull();
    }
  });

  test("a directional light sits at the tuned light's distance, so animations move it the same way", () => {
    expect(rigs.word.directional).toBe(true);
    expect(len(rigs.word.at)).toBeCloseTo(len(LIGHT), 9);
  });

  test("the cube's point light keeps its finite distance, so its faces carry a gradient as it moves", () => {
    expect(rigs.cube.directional).toBe(false);
    expect(rigs.cube.at).toEqual(sceneParams("cube", "motion").light);
    expect(len(rigs.cube.at)).toBeLessThan(8);
  });

  test("the turn is a rotation", () => {
    for (const r of Object.values(rigs)) {
      const [a, b, c] = [r.turn.slice(0, 3), r.turn.slice(3, 6), r.turn.slice(6, 9)];
      const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i]!, 0);
      for (const [x, y, want] of [[a, a, 1], [b, b, 1], [c, c, 1], [a, b, 0], [b, c, 0], [a, c, 0]] as const) expect(dot(x, y)).toBeCloseTo(want, 9);
    }
  });

  test("a malformed or missing light is rejected with a rebuild hint", () => {
    expect(() => parseRigs(null)).toThrow(/rebuild/);
    expect(() => parseRigs({ ...rigs, cube: { ...rigs.cube, zoom: "1" } })).toThrow(/cube/);
    expect(() => parseRigs({ ...rigs, heart: { ...rigs.heart, turn: [1, 0, 0] } })).toThrow(/heart/);
    expect(() => parseRigs({ ...rigs, word: { ...rigs.word, crease: { below: 0.9 } } })).toThrow(/word/);
    const { logo: _, ...noLogo } = rigs;
    expect(() => parseRigs(noLogo)).toThrow(/logo/);
  });
});
