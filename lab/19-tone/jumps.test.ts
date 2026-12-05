import { describe, expect, test } from "bun:test";
import { lightPath, summarise } from "./jumps.ts";
import { pointerLight } from "./anims.ts";

describe("jump measure", () => {
  test("a frame far above both neighbours and the median is a spike; a steady sweep is not", () => {
    expect(summarise([10, 12, 11, 90, 12, 10, 11]).spikes).toBe(1);
    expect(summarise([80, 85, 90, 95, 90, 85, 80]).spikes).toBe(0);
    expect(summarise([10, 12, 11, 90, 12, 10, 11])).toMatchObject({ frames: 7, median: 11, max: 90 });
  });

  test("the orbit path closes and keeps the light's height and radius", () => {
    const path = lightPath("orbit", [-1.32, 2.39, -6.35], 60);
    expect(path).toHaveLength(480);
    for (const at of path) {
      expect(at[1]).toBeCloseTo(2.39, 9);
      expect(Math.hypot(at[0], at[2])).toBeCloseTo(Math.hypot(-1.32, -6.35), 9);
    }
  });

  test("the follow path eases toward the pointer and stays in the pointer's range", () => {
    const path = lightPath("follow", [-1.32, 2.39, -6.35], 60);
    const far = pointerLight(1.2, -0.2);
    for (const at of path) {
      expect(Math.abs(at[0])).toBeLessThanOrEqual(Math.abs(far[0]));
      expect(at[2]).toBeCloseTo(-3.5, 2);
    }
  });
});
