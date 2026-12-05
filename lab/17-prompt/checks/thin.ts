import { box, capsule, sphere, type Scene } from "../api.ts";
export const prompt = "rods of radius 1/120, 1/60, 1/30 and 1/15 of the height, balls of radius 0.05, 0.1 and 0.2";
const H = 3;
export const scene: Scene = {
  parts: [
    box([4.2, 0.3, 0.6]).at(0, 1.35, 0),
    capsule([-1.5, -1.5, 0], [-1.5, 1.2, 0], H / 120),
    capsule([-0.5, -1.5, 0], [-0.5, 1.2, 0], H / 60),
    capsule([0.5, -1.5, 0], [0.5, 1.2, 0], H / 30),
    capsule([1.5, -1.5, 0], [1.5, 1.2, 0], H / 15),
    sphere(0.05).at(-1.9, 0.4, 0.3), sphere(0.1).at(-1.9, -0.2, 0.3), sphere(0.2).at(-1.9, -1.0, 0.3),
  ],
};
