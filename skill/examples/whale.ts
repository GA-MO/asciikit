import { capsule, ellipsoid, extrude, smoothUnion, sphere, union, wedge, type Scene, type Vec2 } from "../lib/scene.ts";

export const prompt = "A humpback whale gliding in side view across a long frame, head to the left, a dark mouth line and grooved throat pleats, a long knobbed pectoral fin swept back, a small dorsal hump and tail flukes lifted in a slow arc. Light from straight above running the whole length of the back, the belly falling into shadow that opens into the dark water; deep-sea calm.";

const body = smoothUnion(
  ellipsoid([1.3, 0.62, 0.6]).at(-0.6, 0, 0),
  ellipsoid([1.0, 0.5, 0.48]).at(0.6, 0.08, 0),
  capsule([1.2, 0.15, 0], [2.35, 0.62, 0], 0.32, 0.1),
  0.35,
);
const fluke: Vec2[] = [[0, 0], [0.55, 0.45], [0.95, 0.35], [0.45, 0], [0.95, -0.35], [0.55, -0.45]];
const tail = extrude(fluke, 0.1).rotate(0, 0, 35).at(2.3, 0.6, 0);
const fin = union(ellipsoid([0.85, 0.13, 0.2]).rotate(0, -15, -40).at(-0.3, -0.6, 0.45), ...[0, 1, 2, 3].map((i) => sphere(0.07).at(-0.82 + 0.33 * i, -0.18 - 0.28 * i, 0.55))).tone(0.85);
const jaw = ellipsoid([1.1, 0.32, 0.5]).at(-0.85, -0.3, 0.03).tone(0.6);
const pleats = union(...[0, 1, 2, 3].map((i) => capsule([-1.75 + 0.12 * i, -0.33 - 0.06 * i, 0.42], [-0.35, -0.42 - 0.05 * i, 0.42], 0.035))).tone(0.15);
const hump = wedge([0.45, 0.28, 0.14]).at(1.15, 0.5, 0);
const eye = sphere(0.14).at(-1.05, 0, 0.48).tone(0);
const mouth = capsule([-1.88, -0.12, 0.3], [-0.95, -0.2, 0.5], 0.04).tone(0);

export const scene: Scene = {
  parts: [union(body, hump, tail, fin, jaw, pleats, eye, mouth).rotate(0, -12, 7)],
  light: "top",
  tone: { ambient: 0.1, exposure: -0.35, contrast: 0.85, floor: 0.06 },
  cols: 150,
  aspect: 1.9,
};
