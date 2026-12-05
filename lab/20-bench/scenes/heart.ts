import { box, ellipsoid, smoothUnion, type Scene } from "../../../skill/lib/scene.ts";

export const prompt = "A puffy heart face-on, light pooling on the left lobe, a crisp notch and a sharp tip falling into shadow.";

const lobe = ellipsoid([0.55, 0.55, 0.4]).at(0.5, 0.42, 0);
const tip = box([0.92, 0.92, 0.46], 0.14).rotate(0, 0, 45).at(0, -0.22, 0);

export const scene: Scene = {
  parts: [smoothUnion(lobe.mirrorX(), tip, 0.45)],
  light: "upper-left",
  cols: 96,
};
