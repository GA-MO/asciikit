import { box, union, wedge, type Scene } from "../api.ts";

export const prompt = "บ้านหลังเล็ก หลังคาจั่ว มีประตูและหน้าต่างสองบาน";

const walls = box([2.4, 1.6, 1.8]).at(0, 0.8, 0);
const roof = wedge([2.8, 1.2, 2.0]).at(0, 2.2, 0).tone(0.15);
const door = box([0.5, 0.9, 0.1]).at(0, 0.45, 0.9).tone(0.1);
const windows = box([0.5, 0.5, 0.1]).at(0.8, 0.95, 0.9).tone(0.1).mirrorX();

export const scene: Scene = {
  parts: [union(walls, roof, door, windows).rotate(15, -30, 0)],
};
