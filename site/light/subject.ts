import { box, capsule, ellipsoid, smoothUnion, sphere, subtract, union, wedge, type Shape } from "../../skill/lib/scene.ts";

const teeth = (y: number, n: number, z: number): Shape[] =>
  Array.from({ length: n }, (_, i) => {
    const x = -0.34 + (0.68 * i) / (n - 1);
    return box([0.085, 0.14, 0.12], 0.025).at(x, y, z - 0.9 * x * x);
  });

export const skull = (): Shape => {
  const cranium = ellipsoid([0.98, 0.94, 1.06]).at(0, 0.38, -0.12);
  const face = ellipsoid([0.7, 0.56, 0.58]).at(0, -0.32, 0.34);
  const brow = capsule([-0.46, 0.18, 0.74], [0.46, 0.18, 0.74], 0.14);
  const cheek = sphere(0.22).at(0.56, -0.22, 0.42).mirrorX();
  const arch = capsule([0.6, -0.24, 0.3], [0.86, -0.18, -0.2], 0.1).mirrorX();
  const maxilla = ellipsoid([0.46, 0.2, 0.42]).at(0, -0.66, 0.42);
  const bone = smoothUnion(cranium, face, brow, cheek, arch, maxilla, 0.16);
  const sockets = ellipsoid([0.27, 0.25, 0.3]).at(0.35, -0.02, 0.82).mirrorX();
  const nasal = wedge([0.26, 0.32, 0.6]).at(0, -0.36, 0.86);
  const shell = subtract(bone, sockets, nasal);
  const voids = union(ellipsoid([0.24, 0.22, 0.12]).at(0.35, -0.02, 0.62).mirrorX(), wedge([0.2, 0.26, 0.2]).at(0, -0.38, 0.62)).tone(0);
  const jaw = smoothUnion(
    ellipsoid([0.5, 0.26, 0.46]).at(0, -1.02, 0.3),
    capsule([0.44, -0.98, 0.18], [0.56, -0.5, -0.1], 0.13).mirrorX(),
    0.12,
  );
  const gum = box([0.8, 0.34, 0.24]).at(0, -0.85, 0.66).tone(0);
  return union(shell, voids, jaw, gum, ...teeth(-0.77, 6, 0.86), ...teeth(-0.93, 6, 0.8)).rotate(6, -18, 0);
};

export const FRAME = { cols: 80, aspect: 1 };
