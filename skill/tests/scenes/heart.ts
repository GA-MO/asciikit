import { box, ellipsoid, smoothUnion, type Scene } from "../../lib/scene.ts";

export const prompt = "a puffy 3D heart";

const lobe = ellipsoid([0.62, 0.62, 0.42]).at(0.44, 0.3, 0);
const tip = box([0.95, 0.95, 0.5], 0.2).rotate(0, 0, 45).at(0, -0.3, 0);

export const scene: Scene = {
  parts: [smoothUnion(lobe.mirrorX(), tip, 0.25)],
  light: "close",
};
