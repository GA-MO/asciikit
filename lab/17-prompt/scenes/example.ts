import { box, cylinder, smoothUnion, sphere, subtract, union, type Scene } from "../api.ts";

export const prompt = "เห็ดดอกใหญ่หนึ่งดอก หมวกมีจุดสีเข้ม";

const capRadius = 1.2;
const cap = subtract(sphere(capRadius), box([3, 1.5, 3]).at(0, -0.75, 0)).at(0, 0.5, 0);
const stem = cylinder(0.45, 1.8, 0.12).at(0, -0.4, 0);

const spot = (sideDeg: number, upDeg: number, r: number) => {
  const a = (sideDeg * Math.PI) / 180, b = (upDeg * Math.PI) / 180;
  return sphere(r)
    .at(capRadius * Math.cos(b) * Math.sin(a), 0.5 + capRadius * Math.sin(b), capRadius * Math.cos(b) * Math.cos(a))
    .tone(0.1);
};

const mushroom = union(
  smoothUnion(cap, stem, 0.2),
  spot(-35, 40, 0.24),
  spot(25, 55, 0.2),
  spot(50, 30, 0.18),
  spot(-5, 25, 0.17),
  spot(-65, 15, 0.16),
);

export const scene: Scene = {
  parts: [mushroom.rotate(12, 0, 0)],
};
