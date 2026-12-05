import { cylinder, text3d, torus, union, type Scene } from "../lib/scene.ts";

export const prompt = "โลโก้ตัวอักษร K ตัวหนา ล้อมด้วยวงแหวน";

const letter = text3d("K", { size: 1.8, depth: 0.5 });
const backing = cylinder(1.45, 0.2).rotate(90, 0, 0).at(0, 0, -0.3).tone(0);
const ring = torus(1.6, 0.18).rotate(90, 0, 0);

export const scene: Scene = {
  parts: [union(letter, backing, ring).rotate(0, -8, 0)],
};
