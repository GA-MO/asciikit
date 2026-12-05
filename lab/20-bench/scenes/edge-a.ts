import { extrude, subtract, type Scene, type Vec2 } from "../../../skill/lib/scene.ts";

export const prompt = "A fictional brand mark: a bold capital A with a flat top and a triangular notch instead of a crossbar, an extruded block letter turned to show its thickness, its outline drawn.";

const outline: Vec2[] = [[-0.24, 0.97], [0.24, 0.97], [0.84, -0.97], [0.38, -0.97], [0.26, -0.57], [-0.26, -0.57], [-0.37, -0.97], [-0.84, -0.97]];
const notch: Vec2[] = [[0, 0.33], [-0.16, -0.23], [0.16, -0.23]];

export const scene: Scene = {
  parts: [subtract(extrude(outline, 0.44), extrude(notch, 1)).rotate(-12, -18, 0)],
  light: "upper-left",
  edges: true,
  cols: 96,
};
