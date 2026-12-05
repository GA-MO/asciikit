import { sphere, union, type Scene } from "../api.ts";

export const prompt = "ทรงกลมหลายลูกเรียงเป็นเกลียวลอยขึ้นไป";

const count = 10;
const balls = Array.from({ length: count }, (_, i) => {
  const t = i / (count - 1);
  const angle = (i * 45 * Math.PI) / 180;
  return sphere(0.45 - 0.22 * t).at(1.2 * Math.sin(angle), -1.6 + 3.2 * t, 1.2 * Math.cos(angle));
});

export const scene: Scene = {
  parts: [union(...balls).rotate(15, 0, 0)],
};
