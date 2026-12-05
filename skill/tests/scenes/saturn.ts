import { cylinder, sphere, subtract, type Scene } from "../../lib/scene.ts";

export const prompt = "a ringed planet: a ball with a wide flat ring around it, tilted toward the viewer";

const ring = subtract(cylinder(1.97, 0.04), cylinder(1.33, 0.2)).rotate(0, 0, -18.33).rotate(16.04, 0, 0);

export const scene: Scene = {
  parts: [sphere(0.95), ring],
};
