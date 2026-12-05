import { describe, expect, test } from "bun:test";
import { LIGHT } from "../core/frame.ts";
import { GL_SCENE_IDS } from "../14-webgl/gl-scenes.ts";
import { ANIMS, ANIM_IDS, REST, lightAt, pathAt, type Light } from "./anims.ts";
import { sceneParams } from "./map.ts";
import { rigOf } from "./rig.ts";

const flat = (l: Light) => [...l.at, l.key, l.ambient, ...(l.spot ? [...l.spot.aim, l.spot.open] : [])];
const step = (a: Light, b: Light) => Math.max(...flat(a).map((x, i) => Math.abs(x - flat(b)[i]!)));

describe("light animations", () => {
  test("they rest at the tuned light", () => expect(REST).toEqual(LIGHT));

  for (const scene of GL_SCENE_IDS) {
    const base = rigOf(sceneParams(scene, "motion")).at;
    for (const id of ANIM_IDS) {
      const { seconds, still } = ANIMS[id];
      test(`${scene} ${id} loops with no jump`, () => {
        expect(step(lightAt(id, seconds - 1e-9, base, base), lightAt(id, 0, base, base))).toBeLessThan(1e-6);
        let worst = 0;
        for (let t = 0; t < seconds; t += 1 / 240) worst = Math.max(worst, step(lightAt(id, t, base, base), lightAt(id, t + 1 / 240, base, base)));
        expect(worst).toBeLessThan(0.05);
      });

      test(`${scene} ${id} reduced-motion still is the scene's own light at full strength`, () => {
        const l = lightAt(id, still, base, base);
        expect(l.at.map((x) => +x.toFixed(6))).toEqual(base.map((x) => +x.toFixed(6)));
        expect(l.key).toBeCloseTo(1, 6);
        expect(l.ambient).toBeCloseTo(1, 6);
        if (l.spot) expect(l.spot.open).toBeCloseTo(1, 6);
      });
    }
  }

  test("the spotlight starts and ends in the dark and opens fully in the middle", () => {
    expect(lightAt("spot", 0, REST, REST).key).toBe(0);
    expect(lightAt("spot", 2, REST, REST).spot?.open).toBe(0);
    expect(lightAt("spot", 6, REST, REST).spot?.open).toBeCloseTo(1, 6);
  });

  test("breathing stays above zero so the object never vanishes", () => {
    for (let t = 0; t < ANIMS.breathe.seconds; t += 0.05) expect(lightAt("breathe", t, REST, REST).key).toBeGreaterThanOrEqual(0.15);
  });

  test("the follow path stays inside the picture", () => {
    for (let t = 0; t < ANIMS.follow.seconds; t += 0.05) for (const v of pathAt(t)) expect(v > 0.05 && v < 0.95).toBe(true);
  });
});
