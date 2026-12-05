import { box, union, wedge, type Scene } from "../../lib/scene.ts";

export const prompt = "a small house with a gable roof, a door and two windows";

const walls = box([2.4, 1.6, 1.8]).at(0, 0.8, 0);
const roof = wedge([3, 1.3, 2.1]).at(0, 2.25, 0).tone(0.2);
const door = box([0.55, 1, 0.1]).at(0, 0.5, 0.9).tone(0);
const windows = box([0.5, 0.5, 0.1]).at(0.75, 1, 0.9).tone(0).mirrorX();
const chimney = box([0.3, 0.7, 0.3]).at(0.8, 2.55, 0).tone(0.2);

export const scene: Scene = {
  parts: [union(walls, roof, door, windows, chimney).rotate(6, -12, 0)],
  light: "faces",
};
