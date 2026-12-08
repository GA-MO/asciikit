import { box, cylinder, ellipsoid, intersect, sphere, subtract, union, type Scene, type Vec3 } from "../../skill/lib/scene.ts";

export const prompt = "An orrery in deep space: a ringed giant tilted twenty degrees holds the centre, its ring system split by a dark gap, three moons at different depths around it. One point light you can move: the moons cast their shadows across the ring and the ring casts its band across the globe. Dark field, every surface in graded grey.";

export const GRID = { cols: 12, rows: 8 } as const;

export function lightAt(k: number): Vec3 {
  const i = k % GRID.cols, j = Math.floor(k / GRID.cols) % GRID.rows;
  const u = i / (GRID.cols - 1), v = j / (GRID.rows - 1);
  const d: Vec3 = [(u - 0.5) * 2.6, (0.5 - v) * 2, -1], l = Math.hypot(...d);
  return [(d[0] / l) * 5.5, (d[1] / l) * 5.5, (d[2] / l) * 5.5];
}

const globe = ellipsoid([1.25, 1.13, 1.25]);
const band = (y: number, h: number, t: number) => intersect(ellipsoid([1.262, 1.142, 1.262]), box([3, h, 3]).at(0, y, 0)).tone(t);
const ringC = subtract(cylinder(1.91, 0.02), cylinder(1.55, 0.2)).tone(0.4);
const ringB = subtract(cylinder(2.43, 0.024), cylinder(1.93, 0.2));
const ringA = subtract(cylinder(2.84, 0.02), cylinder(2.58, 0.2)).tone(0.8);
const giant = union(globe, band(0.34, 0.16, 0.6), band(-0.32, 0.14, 0.62), band(0.66, 0.08, 0.76), band(-0.66, 0.08, 0.8), ringC, ringB, ringA).rotate(23, 0, -17);
const moons = union(sphere(0.2).at(-3.0, 1.35, 0.4), sphere(0.24).at(3.45, 1.5, 1.2).tone(0.85), sphere(0.5).at(-3.35, -1.55, -1.0));

export const scene = (t: number): Scene => ({
  parts: [union(giant, moons)],
  light: { at: lightAt(Math.round(t * GRID.cols * GRID.rows)) },
  tone: { ambient: 0.05, rim: 0.3, exposure: 0.6, contrast: 1.15 },
  cols: 132,
  aspect: 2.1,
});
