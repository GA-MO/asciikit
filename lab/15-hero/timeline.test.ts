import { expect, test } from "bun:test";
import { HOLD, LOOP, MORPH, SEQUENCE, STILL_AT, shotAt } from "./timeline.ts";

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

test("the last frame of the loop runs into the first without a jump", () => {
  const end = shotAt(LOOP - 1e-6), start = shotAt(0);
  expect(Math.abs(wrap(end.spin - start.spin))).toBeLessThan(1e-4);
  expect(end.b).toBe(start.a);
  expect(Math.abs(end.drift[0] - start.drift[0])).toBeLessThan(1e-4);
});

test("spin and morph move smoothly across the whole loop", () => {
  const dt = 1 / 240;
  let maxStep = 0;
  for (let t = 0; t < LOOP; t += dt) {
    const a = shotAt(t), b = shotAt(t + dt);
    maxStep = Math.max(maxStep, Math.abs(wrap(b.spin - a.spin)));
    const shape = (s: typeof a) => SEQUENCE.indexOf(s.a) + s.mix;
    const step = (shape(b) - shape(a) + SEQUENCE.length) % SEQUENCE.length;
    expect(step).toBeLessThan(0.02);
  }
  expect(maxStep).toBeLessThan(0.03);
});

test("every hold faces the front or the back, and the still frame is the ring at rest", () => {
  SEQUENCE.forEach((_, k) => {
    const mid = shotAt(k * (HOLD + MORPH) + HOLD / 2);
    expect(mid.mix).toBe(0);
    expect(Math.abs(wrap(mid.spin - k * Math.PI))).toBeLessThan(1e-6);
  });
  const still = shotAt(STILL_AT);
  expect(still.a).toBe("torus");
  expect(still.mix).toBe(0);
  expect(Math.abs(still.spin)).toBeLessThan(1e-9);
});
