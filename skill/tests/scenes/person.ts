import { box, capsule, ellipsoid, sphere, union, type Scene } from "../../lib/scene.ts";

export const prompt = "a person standing and waving";

const head = sphere(0.4).at(0, 1.5, 0);
const torso = box([0.9, 1.2, 0.5], 0.2).at(0, 0.5, 0);
const legs = capsule([0.22, -0.1, 0], [0.3, -1.6, 0], 0.16).mirrorX();
const feet = ellipsoid([0.2, 0.1, 0.28]).at(0.3, -1.7, 0.08).mirrorX();
const restingArm = capsule([-0.5, 1.0, 0], [-0.8, -0.1, 0], 0.13);
const upperArm = capsule([0.5, 1.0, 0], [1.0, 1.4, 0], 0.13);
const forearm = capsule([1.0, 1.4, 0], [1.15, 2.2, 0], 0.12);
const hand = ellipsoid([0.17, 0.22, 0.1]).rotate(0, 0, -10).at(1.18, 2.35, 0);

export const scene: Scene = {
  parts: [union(head, torso, legs, feet, restingArm, upperArm, forearm, hand)],
};
