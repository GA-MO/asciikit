import { capsule, cone, ellipsoid, smoothUnion, sphere, union, type Scene } from "../lib/scene.ts";

export const prompt = "A red fox sitting upright in a tall portrait frame, seen three-quarter and facing left: tall pointed ears, a long narrow muzzle ending in a dark nose, a slim pale chest, straight front legs in dark stockings and a big bushy tail curled around its feet with a white tip. Light from the upper left catching the face and chest, the back and haunch turning into soft shadow; calm, elegant and alert.";

const body = smoothUnion(
  ellipsoid([0.58, 0.6, 0.55]).at(0.42, 0.62, 0),
  ellipsoid([0.38, 0.85, 0.4]).rotate(0, 0, -14).at(-0.15, 1.35, 0),
  capsule([-0.18, 1.85, 0], [-0.32, 2.3, 0], 0.28, 0.24),
  0.3,
).tone(0.85);
const bib = smoothUnion(
  ellipsoid([0.27, 0.6, 0.3]).rotate(0, 0, -14).at(-0.42, 1.55, 0.04),
  ellipsoid([0.23, 0.3, 0.26]).at(-0.5, 2.12, 0.02),
  0.15,
);
const ear = cone(0.2, 0.62).rotate(0, 0, 8).tone(0.85);
const earTip = cone(0.12, 0.27).rotate(0, 0, 8).at(-0.03, 0.18, 0).tone(0.1);
const head = union(
  smoothUnion(
    ellipsoid([0.44, 0.36, 0.38]),
    capsule([-0.2, -0.06, 0], [-0.92, -0.17, 0], 0.23, 0.09),
    0.15,
  ).tone(0.85),
  capsule([-0.12, -0.2, 0], [-0.78, -0.26, 0], 0.18, 0.06),
  sphere(0.13).at(-0.97, -0.15, 0).tone(0),
  ellipsoid([0.15, 0.09, 0.1]).rotate(0, 0, -15).at(-0.33, 0.08, 0.28).tone(0),
  union(ear, earTip).at(0.05, 0.48, 0.26),
  union(ear, earTip).at(0.12, 0.45, -0.26),
).rotate(0, 35, 0).at(-0.4, 2.5, 0);
const leg = (z: number) => union(
  capsule([-0.55, 1.1, z], [-0.68, 0.3, z], 0.13, 0.11).tone(0.8),
  capsule([-0.65, 0.78, z], [-0.7, 0.08, z], 0.115, 0.11).tone(0.1),
);
const tail = smoothUnion(
  capsule([0.9, 0.55, -0.1], [1.05, 0.3, 0.4], 0.38, 0.42),
  capsule([1.05, 0.3, 0.4], [0.3, 0.2, 0.8], 0.42, 0.33),
  capsule([0.3, 0.2, 0.8], [-0.5, 0.16, 0.7], 0.33, 0.24),
  0.2,
).tone(0.85);
const tailTip = capsule([-0.45, 0.16, 0.7], [-0.98, 0.17, 0.5], 0.25, 0.09);

export const scene: Scene = {
  parts: [union(body, bib, head, leg(0.16), leg(-0.16), tail, tailTip).rotate(0, 15, 0)],
  light: "upper-left",
  tone: { ambient: 0.18, floor: 0.04, exposure: 0.3 },
  cols: 100,
  aspect: 0.8,
};
